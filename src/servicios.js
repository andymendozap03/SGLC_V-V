import { esquemaRegistro, esquemaAcceso, esquemaPersona, esquemaIdentificador,
  esquemaBusqueda, esquemaEstadoPaciente } from './validation.js';

// Las dependencias reales se proporcionan desde crearAplicacion.
// En las pruebas solo se sustituyen consultas y operaciones criptográficas.
export function crearServicios({ conexiones, generarHash, compararHash, hashSimulado }) {
  async function consultarEstadoInicial() {
    const { rows: filas } = await conexiones.query('SELECT EXISTS(SELECT 1 FROM public."Usuario") AS configured');
    return { necesitaAdministrador: !filas[0].configured };
  }

  async function registrarUsuario(entrada) {
    const datos = esquemaRegistro.parse(entrada);
    const hash = await generarHash(datos.contrasena, 12);
    const { contrasena, confirmarContrasena, ...persona } = datos;
    const { rows: filas } = await conexiones.query('CALL public.sp_registrar_usuario($1::jsonb, $2::text, NULL::integer, NULL::boolean)', [JSON.stringify(persona), hash]);
    return { idUsuario: filas[0].p_id_usuario, esAdministrador: filas[0].p_es_administrador };
  }

  async function verificarCredenciales(entrada) {
    const datos = esquemaAcceso.parse(entrada);
    const { rows: filas } = await conexiones.query('SELECT public.fn_usuario_login($1) AS usuario', [datos.nombreUsuario]);
    const usuario = filas[0].usuario;
    const valido = await compararHash(datos.contrasena, usuario?.contrasenaHash || hashSimulado);
    if (!usuario || !valido) return null;
    await conexiones.query('CALL public.sp_registrar_acceso($1)', [usuario.idUsuario]);
    return usuario.idUsuario;
  }

  async function obtenerUsuarioSesion(identificador) {
    const idUsuario = esquemaIdentificador.parse(identificador);
    const { rows: filas } = await conexiones.query('SELECT public.fn_usuario_sesion($1) AS usuario', [idUsuario]);
    return filas[0].usuario;
  }

  async function listarPacientes(idUsuario, filtros) {
    const { q: busqueda, page: pagina, estado } = esquemaBusqueda.parse(filtros);
    const { rows: filas } = await conexiones.query('SELECT public.fn_buscar_pacientes($1,$2,$3,$4) AS resultado', [idUsuario, busqueda, pagina, estado]);
    return filas[0].resultado;
  }

  async function obtenerPaciente(idUsuario, identificador) {
    const idPaciente = esquemaIdentificador.parse(identificador);
    const { rows: filas } = await conexiones.query('SELECT public.fn_obtener_paciente($1,$2) AS paciente', [idUsuario, idPaciente]);
    return filas[0].paciente;
  }

  async function guardarPaciente(idUsuario, identificador, entrada) {
    const datos = esquemaPersona.parse(entrada);
    // null representa un alta; un identificador positivo representa una edición.
    const idPaciente = identificador === null ? null : esquemaIdentificador.parse(identificador);
    const consulta = idPaciente === null
      ? 'CALL public.sp_guardar_paciente($1,NULL::integer,$2::jsonb,NULL::integer)'
      : 'CALL public.sp_guardar_paciente($1,$2,$3::jsonb,NULL::integer)';
    const parametros = idPaciente === null ? [idUsuario, JSON.stringify(datos)] : [idUsuario, idPaciente, JSON.stringify(datos)];
    const { rows: filas } = await conexiones.query(consulta, parametros);
    return { idPaciente: filas[0].p_resultado };
  }

  async function cambiarEstadoPaciente(idUsuario, identificador, entrada) {
    const datos = esquemaEstadoPaciente.parse(entrada);
    const idPaciente = esquemaIdentificador.parse(identificador);
    await conexiones.query('CALL public.sp_cambiar_estado_paciente($1,$2,$3)', [idUsuario, idPaciente, datos.activo]);
    return { message: 'Estado actualizado.' };
  }

  return { consultarEstadoInicial, registrarUsuario, verificarCredenciales,
    obtenerUsuarioSesion, listarPacientes, obtenerPaciente, guardarPaciente, cambiarEstadoPaciente };
}
