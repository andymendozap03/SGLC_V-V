import express from 'express';
import helmet from 'helmet';
import analizarCookies from 'cookie-parser';
import { rateLimit as limitarFrecuencia } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomBytes as generarBytesAleatorios } from 'node:crypto';
import { fileURLToPath as rutaDesdeURL } from 'node:url';
import { ZodError } from 'zod';
import { crearServicios } from './servicios.js';
import { puede, validarSecreto, revocarSesion } from './seguridad.js';
import { esquemaRegistro, esquemaAcceso, esquemaDocumento } from './validation.js';

// No atribuir todos los errores internos a una indisponibilidad de PostgreSQL.
function respuestaErrorNoClasificado(error) {
  const erroresConexion = ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH', 'EAI_AGAIN', 'ENOTFOUND', '08000', '08001', '08003', '08004', '08006', '08007', '08P01', '57P01', '57P02', '57P03'];
  if (erroresConexion.includes(error.code)) {
    return { status: 503, message: 'El servicio no está disponible temporalmente. Intenta de nuevo más tarde.' };
  }
  return { status: 500, message: 'No se pudo completar la operación por un error interno.' };
}

export function crearAplicacion({ conexiones, secreto, origen = 'http://localhost:3000', produccion = false, limitarIntentos = true }) {
  validarSecreto(secreto);
  const aplicacion = express();
  const sesionesRevocadas = new Map();
  // Las sesiones de este prototipo de una instancia terminan al reiniciar el servidor.
  const secretoFirma = secreto + ':' + generarBytesAleatorios(32).toString('hex');
  const cookieSesion = { httpOnly: true, secure: produccion, sameSite: 'strict', path: '/' };
  const hashSimulado = bcrypt.hashSync(generarBytesAleatorios(32).toString('hex'), 12);
  const servicios = crearServicios({ conexiones, generarHash: bcrypt.hash, compararHash: bcrypt.compare, hashSimulado });
  aplicacion.disable('x-powered-by');
  aplicacion.use(helmet({ strictTransportSecurity: produccion ? undefined : false }));
  aplicacion.use(express.json({ limit: '24kb' }));
  aplicacion.use(analizarCookies());
  aplicacion.use('/api', (solicitudHttp, respuestaHttp, siguiente) => {
    respuestaHttp.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(solicitudHttp.method) && (solicitudHttp.get('origin') !== origen || !solicitudHttp.is('application/json'))) {
      return respuestaHttp.status(403).json({ message: 'Solicitud de origen no permitido.' });
    }
    siguiente();
  });
  if (limitarIntentos) {
    aplicacion.use('/api', limitarFrecuencia({ windowMs: 60000, limit: 180, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Demasiadas solicitudes. Intenta en un minuto.' } }));
    // Los errores de formulario se detectan antes de consumir intentos de autenticación.
    aplicacion.use('/api/auth/login', (solicitudHttp,respuestaHttp,siguiente) => { if (solicitudHttp.method === 'POST') solicitudHttp.accesoValidado = esquemaAcceso.parse(solicitudHttp.body); siguiente(); });
    aplicacion.use('/api/auth/register', (solicitudHttp,respuestaHttp,siguiente) => { if (solicitudHttp.method === 'POST') solicitudHttp.registroValidado = esquemaRegistro.parse(solicitudHttp.body); siguiente(); });
    aplicacion.use('/api/auth/login', limitarFrecuencia({ windowMs: 15 * 60000, limit: 20, skipSuccessfulRequests: true, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Se alcanzó el límite de accesos fallidos. Vuelve a intentar en 15 minutos.' } }));
    // Solo los registros completados consumen esta cuota; corregir un dato no bloquea el registro.
    aplicacion.use('/api/auth/register', limitarFrecuencia({ windowMs: 15 * 60000, limit: 20, skipFailedRequests: true, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Se crearon muchas cuentas desde esta conexión. Intenta de nuevo en 15 minutos.' } }));
  }
  const emitirSesion = (respuestaHttp, identificador) => {
    const token = jwt.sign({}, secretoFirma, { subject: String(identificador), jwtid: generarBytesAleatorios(16).toString('hex'), expiresIn: '2h', issuer: 'medilab', audience: 'medilab-web', algorithm: 'HS256' });
    respuestaHttp.cookie('medilab_session', token, { ...cookieSesion, maxAge: 2 * 3600000 });
  };
  const autenticar = async (solicitudHttp, respuestaHttp, siguiente) => {
    try {
      const contenidoToken = jwt.verify(solicitudHttp.cookies.medilab_session || '', secretoFirma, { algorithms: ['HS256'], issuer: 'medilab', audience: 'medilab-web' });
      if (sesionesRevocadas.has(contenidoToken.jti)) throw new Error('Sesión revocada');
      solicitudHttp.sesion = contenidoToken;
    } catch { return respuestaHttp.status(401).json({ message: 'Inicia sesión para continuar.' }); }
    solicitudHttp.usuario = await servicios.obtenerUsuarioSesion(solicitudHttp.sesion.sub);
    if (!solicitudHttp.usuario) return respuestaHttp.status(401).json({ message: 'La cuenta no está disponible.' });
    siguiente();
  };
  const exigirPermiso = (accion, todos = false) => (solicitudHttp, respuestaHttp, siguiente) => puede(solicitudHttp.usuario, accion, todos) ? siguiente() : respuestaHttp.status(403).json({ message: 'No tienes permiso para esta acción.' });

  aplicacion.get('/api/auth/status', async (solicitudHttp, respuestaHttp) => {
    respuestaHttp.json(await servicios.consultarEstadoInicial());
  });
  aplicacion.post('/api/auth/register', async (solicitudHttp, respuestaHttp) => {
    const resultado = await servicios.registrarUsuario(solicitudHttp.registroValidado || solicitudHttp.body);
    emitirSesion(respuestaHttp, resultado.idUsuario);
    respuestaHttp.status(201).json({ esAdministrador: resultado.esAdministrador });
  });
  aplicacion.post('/api/auth/login', async (solicitudHttp, respuestaHttp) => {
    const idUsuario = await servicios.verificarCredenciales(solicitudHttp.accesoValidado || solicitudHttp.body);
    if (idUsuario === null) return respuestaHttp.status(401).json({ message: 'Usuario o contraseña incorrectos.' });
    emitirSesion(respuestaHttp, idUsuario);
    respuestaHttp.json({ message: 'Sesión iniciada.' });
  });
  aplicacion.get('/api/auth/session', autenticar, (solicitudHttp, respuestaHttp) => respuestaHttp.json(solicitudHttp.usuario));
  aplicacion.post('/api/auth/logout', autenticar, (solicitudHttp, respuestaHttp) => {
    revocarSesion(sesionesRevocadas, solicitudHttp.sesion, Date.now() / 1000);
    respuestaHttp.clearCookie('medilab_session', cookieSesion).json({ message: 'Sesión cerrada.' });
  });
  aplicacion.get('/api/personas/por-documento', autenticar, exigirPermiso('crear', true), exigirPermiso('consultar', true), async (solicitudHttp, respuestaHttp) => {
    const datos = esquemaDocumento.parse(solicitudHttp.query);
    const { rows: filas } = await conexiones.query('SELECT public.fn_persona_por_documento($1,$2,$3) AS persona', [solicitudHttp.usuario.idUsuario, datos.tipoDocumento, datos.numeroDocumento]);
    respuestaHttp.json({ persona: filas[0].persona });
  });
  aplicacion.get('/api/pacientes', autenticar, exigirPermiso('consultar'), async (solicitudHttp, respuestaHttp) => {
    respuestaHttp.json(await servicios.listarPacientes(solicitudHttp.usuario.idUsuario, solicitudHttp.query));
  });
  aplicacion.get('/api/pacientes/:id', autenticar, exigirPermiso('consultar'), async (solicitudHttp, respuestaHttp) => {
    const paciente = await servicios.obtenerPaciente(solicitudHttp.usuario.idUsuario, solicitudHttp.params.id);
    if (!paciente) return respuestaHttp.status(404).json({ message: 'Paciente no encontrado.' });
    respuestaHttp.json(paciente);
  });
  aplicacion.post('/api/pacientes', autenticar, exigirPermiso('crear', true), async (solicitudHttp, respuestaHttp) => {
    respuestaHttp.status(201).json(await servicios.guardarPaciente(solicitudHttp.usuario.idUsuario, null, solicitudHttp.body));
  });
  aplicacion.put('/api/pacientes/:id', autenticar, exigirPermiso('editar'), async (solicitudHttp, respuestaHttp) => {
    respuestaHttp.json(await servicios.guardarPaciente(solicitudHttp.usuario.idUsuario, solicitudHttp.params.id, solicitudHttp.body));
  });
  aplicacion.patch('/api/pacientes/:id/estado', autenticar, exigirPermiso('activar', true), async (solicitudHttp, respuestaHttp) => {
    respuestaHttp.json(await servicios.cambiarEstadoPaciente(solicitudHttp.usuario.idUsuario, solicitudHttp.params.id, solicitudHttp.body));
  });
  aplicacion.use('/api', (solicitudHttp, respuestaHttp) => respuestaHttp.status(404).json({ message: 'Ruta no encontrada.' }));
  aplicacion.use(express.static(rutaDesdeURL(new URL('../public', import.meta.url)), { index: 'index.html' }));
  aplicacion.use((errorCapturado, solicitudHttp, respuestaHttp, _siguiente) => {
    if (errorCapturado instanceof ZodError) return respuestaHttp.status(400).json({ message: 'Revisa los datos del formulario.', errors: errorCapturado.issues.map(indice => ({ field: indice.path.join('.'), message: indice.message })) });
    if (errorCapturado.code === '23505') return respuestaHttp.status(409).json({ message: 'Ya existe una persona con ese documento o una cuenta con ese nombre de usuario.' });
    if (errorCapturado.code === 'P0002') return respuestaHttp.status(404).json({ message: 'Paciente no encontrado.' });
    if (errorCapturado.code === '42501') return respuestaHttp.status(403).json({ message: 'No tienes permiso para esta acción.' });
    if (errorCapturado.code === '22023' || errorCapturado.code === '22007' || errorCapturado.code === '22008' || errorCapturado.type === 'entity.parse.failed') return respuestaHttp.status(400).json({ message: 'Los datos enviados no son válidos.' });
    if (errorCapturado.type === 'entity.too.large') return respuestaHttp.status(413).json({ message: 'El formulario es demasiado grande.' });
    console.error('Error de aplicación:', errorCapturado.code || errorCapturado.name);
    const respuesta = respuestaErrorNoClasificado(errorCapturado);
    respuestaHttp.status(respuesta.status).json({ message: respuesta.message });
  });
  return aplicacion;
}
