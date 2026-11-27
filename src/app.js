import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ZodError } from 'zod';
import { registerSchema, loginSchema, personaSchema, documentoSchema, idSchema, searchSchema, estadoPacienteSchema } from './validation.js';

// No atribuir todos los errores internos a una indisponibilidad de PostgreSQL.
function unclassifiedErrorResponse(error) {
  const connectionErrors = ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH', 'EAI_AGAIN', 'ENOTFOUND', '08000', '08001', '08003', '08004', '08006', '08007', '08P01', '57P01', '57P02', '57P03'];
  if (connectionErrors.includes(error.code)) {
    return { status: 503, message: 'El servicio no está disponible temporalmente. Intenta de nuevo más tarde.' };
  }
  return { status: 500, message: 'No se pudo completar la operación por un error interno.' };
}

export function createApp({ pool, secret, origin = 'http://localhost:3000', production = false, rateLimits = true }) {
  if (!secret || secret.length < 32 || secret.startsWith('REEMPLAZAR')) throw new Error('Configura JWT_SECRET con un valor aleatorio de al menos 32 caracteres.');
  const app = express();
  const revoked = new Map();
  // Las sesiones de este prototipo de una instancia terminan al reiniciar el servidor.
  const signingSecret = secret + ':' + randomBytes(32).toString('hex');
  const cookie = { httpOnly: true, secure: production, sameSite: 'strict', path: '/' };
  const dummyHash = bcrypt.hashSync(randomBytes(32).toString('hex'), 12);
  app.disable('x-powered-by');
  app.use(helmet({ strictTransportSecurity: production ? undefined : false }));
  app.use(express.json({ limit: '24kb' }));
  app.use(cookieParser());
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && (req.get('origin') !== origin || !req.is('application/json'))) {
      return res.status(403).json({ message: 'Solicitud de origen no permitido.' });
    }
    next();
  });
  if (rateLimits) {
    app.use('/api', rateLimit({ windowMs: 60000, limit: 180, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Demasiadas solicitudes. Intenta en un minuto.' } }));
    // Los errores de formulario se detectan antes de consumir intentos de autenticación.
    app.use('/api/auth/login', (req,res,next) => { if (req.method === 'POST') req.validatedLogin = loginSchema.parse(req.body); next(); });
    app.use('/api/auth/register', (req,res,next) => { if (req.method === 'POST') req.validatedRegister = registerSchema.parse(req.body); next(); });
    app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60000, limit: 20, skipSuccessfulRequests: true, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Se alcanzó el límite de accesos fallidos. Vuelve a intentar en 15 minutos.' } }));
    // Solo los registros completados consumen esta cuota; corregir un dato no bloquea el registro.
    app.use('/api/auth/register', rateLimit({ windowMs: 15 * 60000, limit: 20, skipFailedRequests: true, standardHeaders: 'draft-8', legacyHeaders: false, message: { message: 'Se crearon muchas cuentas desde esta conexión. Intenta de nuevo en 15 minutos.' } }));
  }
  const issue = (res, id) => {
    const token = jwt.sign({}, signingSecret, { subject: String(id), jwtid: randomBytes(16).toString('hex'), expiresIn: '2h', issuer: 'medilab', audience: 'medilab-web', algorithm: 'HS256' });
    res.cookie('medilab_session', token, { ...cookie, maxAge: 2 * 3600000 });
  };
  const authenticate = async (req, res, next) => {
    try {
      const payload = jwt.verify(req.cookies.medilab_session || '', signingSecret, { algorithms: ['HS256'], issuer: 'medilab', audience: 'medilab-web' });
      if (revoked.has(payload.jti)) throw new Error('Revoked');
      req.session = payload;
    } catch { return res.status(401).json({ message: 'Inicia sesión para continuar.' }); }
    const result = await pool.query('SELECT public.fn_usuario_sesion($1) AS usuario', [Number(req.session.sub)]);
    req.user = result.rows[0].usuario;
    if (!req.user) return res.status(401).json({ message: 'La cuenta no está disponible.' });
    next();
  };
  const can = (user, action, all = false) => user.permisos.some(p => p.modulo === 'pacientes' && p.accion === action && (!all || p.alcance === 'todos'));
  const requirePermission = (action, all = false) => (req, res, next) => can(req.user, action, all) ? next() : res.status(403).json({ message: 'No tienes permiso para esta acción.' });

  app.get('/api/auth/status', async (req, res) => {
    const { rows } = await pool.query('SELECT EXISTS(SELECT 1 FROM public."Usuario") AS configured');
    res.json({ necesitaAdministrador: !rows[0].configured });
  });
  app.post('/api/auth/register', async (req, res) => {
    const data = req.validatedRegister || registerSchema.parse(req.body);
    const hash = await bcrypt.hash(data.contrasena, 12);
    const { contrasena, confirmarContrasena, ...person } = data;
    const { rows } = await pool.query('CALL public.sp_registrar_usuario($1::jsonb, $2::text, NULL::integer, NULL::boolean)', [JSON.stringify(person), hash]);
    issue(res, rows[0].p_id_usuario);
    res.status(201).json({ esAdministrador: rows[0].p_es_administrador });
  });
  app.post('/api/auth/login', async (req, res) => {
    const data = req.validatedLogin || loginSchema.parse(req.body);
    const { rows } = await pool.query('SELECT public.fn_usuario_login($1) AS usuario', [data.nombreUsuario]);
    const user = rows[0].usuario;
    const valid = await bcrypt.compare(data.contrasena, user?.contrasenaHash || dummyHash);
    if (!user || !valid) return res.status(401).json({ message: 'Usuario o contraseña incorrectos.' });
    await pool.query('CALL public.sp_registrar_acceso($1)', [user.idUsuario]);
    issue(res, user.idUsuario);
    res.json({ message: 'Sesión iniciada.' });
  });
  app.get('/api/auth/session', authenticate, (req, res) => res.json(req.user));
  app.post('/api/auth/logout', authenticate, (req, res) => {
    const now = Date.now() / 1000;
    for (const [id, exp] of revoked) if (exp <= now) revoked.delete(id);
    revoked.set(req.session.jti, req.session.exp);
    res.clearCookie('medilab_session', cookie).json({ message: 'Sesión cerrada.' });
  });
  app.get('/api/personas/por-documento', authenticate, requirePermission('crear', true), requirePermission('consultar', true), async (req, res) => {
    const data = documentoSchema.parse(req.query);
    const { rows } = await pool.query('SELECT public.fn_persona_por_documento($1,$2,$3) AS persona', [req.user.idUsuario, data.tipoDocumento, data.numeroDocumento]);
    res.json({ persona: rows[0].persona });
  });
  app.get('/api/pacientes', authenticate, requirePermission('consultar'), async (req, res) => {
    const { q, page, estado } = searchSchema.parse(req.query);
    const { rows } = await pool.query('SELECT public.fn_buscar_pacientes($1,$2,$3,$4) AS resultado', [req.user.idUsuario, q, page, estado]);
    res.json(rows[0].resultado);
  });
  app.get('/api/pacientes/:id', authenticate, requirePermission('consultar'), async (req, res) => {
    const { rows } = await pool.query('SELECT public.fn_obtener_paciente($1,$2) AS paciente', [req.user.idUsuario, idSchema.parse(req.params.id)]);
    if (!rows[0].paciente) return res.status(404).json({ message: 'Paciente no encontrado.' });
    res.json(rows[0].paciente);
  });
  app.post('/api/pacientes', authenticate, requirePermission('crear', true), async (req, res) => {
    const data = personaSchema.parse(req.body);
    const { rows } = await pool.query('CALL public.sp_guardar_paciente($1,NULL::integer,$2::jsonb,NULL::integer)', [req.user.idUsuario, JSON.stringify(data)]);
    res.status(201).json({ idPaciente: rows[0].p_resultado });
  });
  app.put('/api/pacientes/:id', authenticate, requirePermission('editar'), async (req, res) => {
    const data = personaSchema.parse(req.body);
    const { rows } = await pool.query('CALL public.sp_guardar_paciente($1,$2,$3::jsonb,NULL::integer)', [req.user.idUsuario, idSchema.parse(req.params.id), JSON.stringify(data)]);
    res.json({ idPaciente: rows[0].p_resultado });
  });
  app.patch('/api/pacientes/:id/estado', authenticate, requirePermission('activar', true), async (req, res) => {
    const data = estadoPacienteSchema.parse(req.body);
    await pool.query('CALL public.sp_cambiar_estado_paciente($1,$2,$3)', [req.user.idUsuario, idSchema.parse(req.params.id), data.activo]);
    res.json({ message: 'Estado actualizado.' });
  });
  app.use('/api', (req, res) => res.status(404).json({ message: 'Ruta no encontrada.' }));
  app.use(express.static(fileURLToPath(new URL('../public', import.meta.url)), { index: 'index.html' }));
  app.use((err, req, res, _next) => {
    if (err instanceof ZodError) return res.status(400).json({ message: 'Revisa los datos del formulario.', errors: err.issues.map(i => ({ field: i.path.join('.'), message: i.message })) });
    if (err.code === '23505') return res.status(409).json({ message: 'Ya existe una persona con ese documento o una cuenta con ese nombre de usuario.' });
    if (err.code === 'P0002') return res.status(404).json({ message: 'Paciente no encontrado.' });
    if (err.code === '42501') return res.status(403).json({ message: 'No tienes permiso para esta acción.' });
    if (err.code === '22023' || err.code === '22007' || err.code === '22008' || err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Los datos enviados no son válidos.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ message: 'El formulario es demasiado grande.' });
    console.error('Error de aplicación:', err.code || err.name);
    const response = unclassifiedErrorResponse(err);
    res.status(response.status).json({ message: response.message });
  });
  return app;
}
