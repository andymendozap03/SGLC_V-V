import { errorCedula, errorContrasena } from '../public/assets/validation.js';
import { esquemaPersona, esquemaDocumento, esquemaRegistro, esquemaAcceso,
  esquemaIdentificador, esquemaBusqueda, esquemaEstadoPaciente } from '../src/validation.js';
import { puede, validarSecreto, revocarSesion } from '../src/seguridad.js';
import { crearServicios } from '../src/servicios.js';

export const unidades = [
  [1,'errorCedula','Validación de documentos','public/assets/validation.js','Comprueba la estructura y el dígito verificador de la cédula.','Cadena de 10 dígitos; provincias 01-24 o serie 30; tercer dígito y módulo 10.','valor: cadena.','Cadena vacía para una cédula admitida; mensaje cuando incumple una regla.'],
  [2,'errorContrasena','Credenciales','public/assets/validation.js','Comprueba la longitud y el tamaño de la contraseña.','Mínimo 10 caracteres Unicode; máximo 72 bytes UTF-8.','valor: cadena.','Cadena vacía o mensaje de longitud.'],
  [3,'puede','Autorización','src/seguridad.js','Determina si un permiso habilita una acción sobre pacientes.','Deben coincidir módulo y acción; todos=true exige alcance todos.','usuario, accion y todos (booleano opcional).','true cuando existe el permiso; false en caso contrario.'],
  [4,'esquemaPersona.safeParse','Personas','src/validation.js','Valida y normaliza los datos de una persona.','Campos obligatorios; fecha real entre 1900 y hoy; correo, teléfono y longitudes válidas; sin campos extra.','Objeto de persona detallado en cada ficha.','Datos normalizados o errores asociados a los campos.'],
  [5,'esquemaDocumento.safeParse','Documentos','src/validation.js','Valida tipo y número de documento.','Tipo permitido; número alfanumérico con guiones; la cédula usa su verificador.','tipoDocumento y numeroDocumento.','Documento admitido o campos rechazados.'],
  [6,'esquemaRegistro.safeParse','Registro','src/validation.js','Valida los datos del registro de una cuenta.','Usuario de 3-50 caracteres admitidos; contraseña válida y confirmación exacta; sin rol enviado por el cliente.','Persona, nombreUsuario, contrasena y confirmarContrasena.','Registro normalizado o campos rechazados.'],
  [7,'esquemaAcceso.safeParse','Acceso','src/validation.js','Valida y normaliza las credenciales de acceso.','Usuario no vacío de hasta 50 caracteres; contraseña de 1-200; sin campos extra.','nombreUsuario y contrasena.','Credenciales normalizadas o campos rechazados.'],
  [8,'esquemaIdentificador.safeParse','Identificadores','src/validation.js','Convierte un identificador a entero positivo.','Entero entre 1 y 2147483647, inclusive.','Valor numérico o cadena numérica.','Entero convertido o rechazo.'],
  [9,'esquemaBusqueda.safeParse','Pacientes','src/validation.js','Valida los filtros y aplica valores predeterminados.','Texto hasta 100; página 1-100000; estado todos, activos o inactivos.','q, page y estado opcionales.','Filtros normalizados o campos rechazados.'],
  [10,'esquemaEstadoPaciente.safeParse','Pacientes','src/validation.js','Valida la activación o desactivación de pacientes.','activo obligatorio y estrictamente booleano; sin campos extra.','Objeto con activo.','Estado admitido o rechazo.'],
  [11,'validarSecreto','Configuración','src/seguridad.js','Impide iniciar el servidor con una clave JWT no configurada.','Al menos 32 caracteres y sin prefijo REEMPLAZAR.','secreto: cadena.','No lanza error si cumple; excepción si incumple.'],
  [12,'consultarEstadoInicial','Configuración inicial','src/servicios.js','Determina si se necesita crear el primer administrador.','Invierte el indicador de existencia de usuarios; propaga fallos de persistencia.','Sin parámetros; respuesta simulada de la consulta.','Objeto necesitaAdministrador o excepción.'],
  [13,'registrarUsuario','Registro','src/servicios.js','Valida el registro, genera el hash y solicita el alta.','No envía contraseñas en el JSON; coste bcrypt 12; rol inicial decidido por el procedimiento.','Objeto completo de registro; consultas y hash simulados.','Identificador y condición de administrador, o excepción.'],
  [14,'verificarCredenciales','Autenticación','src/servicios.js','Comprueba las credenciales y registra un acceso aceptado.','No registra accesos fallidos; usuario inexistente usa hash de comparación simulado.','Credenciales; consultas y comparación de hash simuladas.','idUsuario o null; excepción ante datos inválidos o fallo de persistencia.'],
  [15,'obtenerUsuarioSesion','Sesiones','src/servicios.js','Recupera al usuario vinculado a una sesión ya verificada.','Identificador positivo válido; no valida ni emite el JWT.','Identificador de usuario; respuesta simulada.','Usuario, null o excepción.'],
  [16,'revocarSesion','Sesiones','src/seguridad.js','Registra la revocación y elimina revocaciones vencidas.','Elimina expiraciones menores o iguales a ahora; conserva las futuras.','Mapa de revocaciones, sesión con jti y exp, ahora en segundos.','Mapa actualizado; no necesita reloj real.'],
  [17,'listarPacientes','Pacientes','src/servicios.js','Valida filtros y solicita la lista para el usuario autenticado.','Respeta límites y valores predeterminados; transmite idUsuario a persistencia.','idUsuario y objeto de filtros.','Resultado de la consulta o excepción.'],
  [18,'obtenerPaciente','Pacientes','src/servicios.js','Solicita un paciente por identificador válido.','No consulta si el identificador es inválido; conserva el usuario solicitante.','idUsuario e identificador de paciente.','Paciente, null o excepción.'],
  [19,'guardarPaciente','Pacientes','src/servicios.js','Valida persona y solicita crear o editar un paciente.','null indica alta; entero positivo indica edición; valida antes de consultar.','idUsuario, identificador o null, objeto completo de persona.','idPaciente o excepción.'],
  [20,'cambiarEstadoPaciente','Pacientes','src/servicios.js','Valida y solicita cambiar el estado de un paciente.','Identificador positivo y activo booleano; no consulta con datos inválidos.','idUsuario, identificador y objeto activo.','Mensaje de confirmación o excepción.']
].map(([numero,nombre,modulo,archivo,descripcion,reglas,parametros,comportamiento]) => ({id:`PU-${String(numero).padStart(2,'0')}`,nombre,modulo,archivo,descripcion,reglas,parametros,comportamiento}));

export const persona = {tipoDocumento:'cedula',numeroDocumento:'1710034065',nombres:'Ana',apellidos:'Mendoza',fechaNacimiento:'2000-02-29',sexo:'femenino',direccion:'Quevedo',telefono:'0991234567',correo:'ana@example.test'};
const registro = {...persona,nombreUsuario:'ANA',contrasena:'Mi clave!2026',confirmarContrasena:'Mi clave!2026'};
const personaRegistro = {...persona,nombreUsuario:'ana'};
export const casos = [];
function agregar(numero,nombre,entrada,esperado,ejecutar) {
  const unidad = unidades[numero-1];
  const orden = casos.filter(caso => caso.unidad === unidad.id).length + 1;
  const codigos = ['CEDULA','CLAVE','PERMISO','PERSONA','DOCUMENTO','REGISTRO','ACCESO','IDENTIFICADOR','BUSQUEDA','ESTADO','SECRETO','INICIAL','ALTAUSUARIO','CREDENCIAL','SESION','REVOCAR','LISTAR','OBTENER','GUARDAR','CAMBIOESTADO'];
  casos.push({id:`TC-${codigos[numero-1]}-${String(orden).padStart(2,'0')}`,unidad:unidad.id,nombre,entrada,esperado,ejecutar});
}
function evaluar(esquema, entrada) {
  const resultado = esquema.safeParse(entrada);
  return resultado.success ? {valido:true,datos:resultado.data} : {valido:false,campos:[...new Set(resultado.error.issues.map(error=>error.path.join('.')))]};
}
function esquema(numero, nombre, entrada, valido, datosOCampos) {
  const esquemas = {4:esquemaPersona,5:esquemaDocumento,6:esquemaRegistro,7:esquemaAcceso,8:esquemaIdentificador,9:esquemaBusqueda,10:esquemaEstadoPaciente};
  agregar(numero,nombre,entrada,valido?{valido:true,datos:datosOCampos}:{valido:false,campos:datosOCampos},()=>evaluar(esquemas[numero],entrada));
}
function fallo(error) {
  return error.issues ? {error:'ZodError',campos:[...new Set(error.issues.map(incidencia=>incidencia.path.join('.')))]} : {error:error.code || error.name};
}
// El doble no ejecuta SQL: registra operación y parámetros y responde con valores fijos.
function preparar(opciones = {}) {
  const consultas=[], hashes=[], comparaciones=[];
  const conexiones = {query:async (consulta,parametros=[])=>{
    const operacion = /(?:public\.)(\w+)/.exec(consulta)?.[1] || 'existeUsuario';
    consultas.push({operacion,parametros:parametros.map(valor=> typeof valor==='string' && valor.startsWith('{') ? JSON.parse(valor):valor)});
    if(opciones.errorConsulta) throw Object.assign(new Error('Fallo de persistencia simulado'),{code:opciones.errorConsulta});
    const respuestas = {
      existeUsuario:[{configured:opciones.configurado ?? false}],
      sp_registrar_usuario:[{p_id_usuario:7,p_es_administrador:opciones.administrador ?? true}],
      fn_usuario_login:[{usuario:opciones.usuario === undefined ? {idUsuario:7,contrasenaHash:'HASH_USUARIO'}:opciones.usuario}],
      sp_registrar_acceso:[], fn_usuario_sesion:[{usuario:opciones.sesion === undefined ? {idUsuario:7,nombreUsuario:'ana',permisos:[]}:opciones.sesion}],
      fn_buscar_pacientes:[{resultado:opciones.lista ?? {pacientes:[],total:0}}],
      fn_obtener_paciente:[{paciente:opciones.paciente === undefined ? {idPaciente:25,nombres:'Ana'}:opciones.paciente}],
      sp_guardar_paciente:[{p_resultado:25}], sp_cambiar_estado_paciente:[]
    };
    if(!Object.hasOwn(respuestas,operacion)) throw new Error('Consulta inesperada');
    return {rows:respuestas[operacion]};
  }};
  const servicios = crearServicios({conexiones,hashSimulado:'HASH_FICTICIO',generarHash:async(valor,costo)=>{hashes.push({valor,costo});return 'HASH_PRUEBA';},compararHash:async(valor,hash)=>{comparaciones.push({valor,hash});return opciones.coincide ?? true;}});
  return {servicios,consultas,hashes,comparaciones};
}
const consulta = (operacion,parametros=[])=>({operacion,parametros});
const esperadoServicio = (resultado,consultas=[],hashes=[],comparaciones=[])=>({resultado,consultas,hashes,comparaciones});
function servicio(numero,nombre,metodo,parametros,opciones,esperado) {
  agregar(numero,nombre,{parametros,simulacion:opciones},esperado,async()=>{
    const contexto=preparar(opciones); let resultado;
    try {resultado=await contexto.servicios[metodo](...parametros);} catch(error){resultado=fallo(error);}
    return {resultado,consultas:contexto.consultas,hashes:contexto.hashes,comparaciones:contexto.comparaciones};
  });
}

// PU-01 y PU-02: tres escenarios representativos por unidad.
for(const [nombre,valor,esperado] of [
 ['Cédula válida','1710034065',''],
 ['Provincia fuera del rango','2500000000','La cédula debe iniciar con un código de provincia entre 01 y 24, o 30 para el exterior.'],
 ['Dígito verificador incorrecto','1710034066','La cédula no es válida: revisa los números y el dígito verificador.']
]) agregar(1,nombre,valor,esperado,()=>errorCedula(valor));
for(const [nombre,valor,esperado] of [
 ['Nueve caracteres','a'.repeat(9),'La contraseña debe tener al menos 10 caracteres.'],
 ['Exactamente diez caracteres','a'.repeat(10),''],
 ['73 bytes ASCII','a'.repeat(73),'La contraseña es demasiado larga: admite hasta 72 bytes; las tildes y emojis ocupan más de uno.']
]) agregar(2,nombre,valor,esperado,()=>errorContrasena(valor));

for(const [nombre,permisos,accion,todos,esperado] of [
 ['Permiso general permitido',[{modulo:'pacientes',accion:'consultar',alcance:'todos'}],'consultar',true,true],
 ['Alcance propio no permite todos',[{modulo:'pacientes',accion:'consultar',alcance:'propios'}],'consultar',true,false],
 ['Acción distinta',[{modulo:'pacientes',accion:'editar',alcance:'todos'}],'consultar',false,false],
]) {const entrada={usuario:{permisos},accion,todos};agregar(3,nombre,entrada,esperado,()=>puede(entrada.usuario,accion,todos));}

esquema(4,'Persona válida',persona,true,persona);
esquema(4,'Fecha inexistente',{...persona,fechaNacimiento:'2023-02-29'},false,['fechaNacimiento']);
esquema(4,'Fecha futura',{...persona,fechaNacimiento:'2099-01-01'},false,['fechaNacimiento']);

esquema(5,'Cédula válida',{tipoDocumento:'cedula',numeroDocumento:'1710034065'},true,{tipoDocumento:'cedula',numeroDocumento:'1710034065'});
esquema(5,'Cédula inválida',{tipoDocumento:'cedula',numeroDocumento:'1710034066'},false,['numeroDocumento']);
esquema(5,'Pasaporte admitido',{tipoDocumento:'pasaporte',numeroDocumento:'AB-123'},true,{tipoDocumento:'pasaporte',numeroDocumento:'AB-123'});

esquema(6,'Registro válido normaliza el usuario',registro,true,{...registro,nombreUsuario:'ana'});
esquema(6,'Confirmación diferente',{...registro,confirmarContrasena:'otra'},false,['confirmarContrasena']);
esquema(6,'No admite rol del cliente',{...registro,rol:'administrador'},false,['']);

esquema(7,'Normaliza usuario a minúsculas',{nombreUsuario:' ANA ',contrasena:'clave'},true,{nombreUsuario:'ana',contrasena:'clave'});
esquema(7,'Usuario vacío',{nombreUsuario:'',contrasena:'clave'},false,['nombreUsuario']);
esquema(7,'Contraseña vacía',{nombreUsuario:'ana',contrasena:''},false,['contrasena']);

for(const [nombre,entrada,valido,resultado] of [['Mínimo válido','1',true,1],['Cero','0',false,['']],['Mayor al máximo','2147483648',false,['']]]) esquema(8,nombre,entrada,valido,resultado);

esquema(9,'Aplica valores predeterminados',{},true,{q:'',page:1,estado:'todos'});
esquema(9,'Página máxima válida',{page:100000},true,{q:'',page:100000,estado:'todos'});
esquema(9,'Página superior al máximo',{page:100001},false,['page']);

esquema(10,'Activación válida',{activo:true},true,{activo:true});
esquema(10,'Desactivación válida',{activo:false},true,{activo:false});
esquema(10,'Rechaza texto',{activo:'true'},false,['activo']);

for(const [nombre,entrada,esperado] of [['Secreto de 32 caracteres','a'.repeat(32),{aceptado:true}],['Secreto de 31 caracteres','a'.repeat(31),{error:'Error'}],['Marcador de configuración','REEMPLAZAR_ESTA_CLAVE_POR_UNA_SEGURA_123456789',{error:'Error'}]]) {
  agregar(11,nombre,entrada,esperado,()=>{try{validarSecreto(entrada);return {aceptado:true};}catch(error){return fallo(error);}});
}

servicio(12,'Sin usuarios requiere administrador','consultarEstadoInicial',[],{configurado:false},esperadoServicio({necesitaAdministrador:true},[consulta('existeUsuario')]));
servicio(12,'Con usuarios no requiere administrador','consultarEstadoInicial',[],{configurado:true},esperadoServicio({necesitaAdministrador:false},[consulta('existeUsuario')]));
servicio(12,'Propaga un fallo de persistencia','consultarEstadoInicial',[],{errorConsulta:'ECONNREFUSED'},esperadoServicio({error:'ECONNREFUSED'},[consulta('existeUsuario')]));

const hashEsperado=[{valor:registro.contrasena,costo:12}];
const consultaRegistro=[consulta('sp_registrar_usuario',[personaRegistro,'HASH_PRUEBA'])];
servicio(13,'Alta inicial y exclusión de contraseñas','registrarUsuario',[registro],{administrador:true},esperadoServicio({idUsuario:7,esAdministrador:true},consultaRegistro,hashEsperado));
servicio(13,'Confirmación inválida evita hash y consulta','registrarUsuario',[{...registro,confirmarContrasena:'otra'}],{},esperadoServicio({error:'ZodError',campos:['confirmarContrasena']}));
servicio(13,'Propaga conflicto por duplicado','registrarUsuario',[registro],{errorConsulta:'23505'},esperadoServicio({error:'23505'},consultaRegistro,hashEsperado));

const acceso={nombreUsuario:'ANA',contrasena:'Mi clave!2026'};
const consultaLogin=[consulta('fn_usuario_login',['ana'])];
const comparacion=[{valor:acceso.contrasena,hash:'HASH_USUARIO'}];
servicio(14,'Credenciales válidas registran el acceso','verificarCredenciales',[acceso],{},esperadoServicio(7,[...consultaLogin,consulta('sp_registrar_acceso',[7])],[],comparacion));
servicio(14,'Contraseña incorrecta no registra el acceso','verificarCredenciales',[acceso],{coincide:false},esperadoServicio(null,consultaLogin,[],comparacion));
servicio(14,'Usuario inexistente usa hash ficticio','verificarCredenciales',[acceso],{usuario:null},esperadoServicio(null,consultaLogin,[],[{valor:acceso.contrasena,hash:'HASH_FICTICIO'}]));

servicio(15,'Obtiene el usuario de la sesión','obtenerUsuarioSesion',['7'],{},esperadoServicio({idUsuario:7,nombreUsuario:'ana',permisos:[]},[consulta('fn_usuario_sesion',[7])]));
servicio(15,'Cuenta no disponible devuelve null','obtenerUsuarioSesion',[7],{sesion:null},esperadoServicio(null,[consulta('fn_usuario_sesion',[7])]));
servicio(15,'Identificador inválido evita consulta','obtenerUsuarioSesion',[0],{},esperadoServicio({error:'ZodError',campos:['']}));

for(const [nombre,mapa,sesion,ahora,esperado] of [
 ['Revoca una sesión vigente',[],{jti:'nueva',exp:200},100,[['nueva',200]]],
 ['Elimina expiración anterior',[['vieja',99],['vigente',150]],{jti:'nueva',exp:200},100,[['vigente',150],['nueva',200]]],
 ['Elimina expiración igual al instante actual',[['limite',100]],{jti:'nueva',exp:200},100,[['nueva',200]]],
]) agregar(16,nombre,{mapa,sesion,ahora},esperado,()=>{const revocadas=new Map(mapa);revocarSesion(revocadas,sesion,ahora);return [...revocadas];});

servicio(17,'Transmite filtros y usuario','listarPacientes',[7,{q:' Ana ',page:'2',estado:'activos'}],{lista:{pacientes:[{idPaciente:25}],total:1}},esperadoServicio({pacientes:[{idPaciente:25}],total:1},[consulta('fn_buscar_pacientes',[7,'Ana',2,'activos'])]));
servicio(17,'Página inválida no consulta','listarPacientes',[7,{page:0}],{},esperadoServicio({error:'ZodError',campos:['page']}));
servicio(17,'Propaga fallo de persistencia','listarPacientes',[7,{}],{errorConsulta:'ECONNREFUSED'},esperadoServicio({error:'ECONNREFUSED'},[consulta('fn_buscar_pacientes',[7,'',1,'todos'])]));

servicio(18,'Obtiene un paciente existente','obtenerPaciente',[7,'25'],{},esperadoServicio({idPaciente:25,nombres:'Ana'},[consulta('fn_obtener_paciente',[7,25])]));
servicio(18,'Paciente ausente devuelve null','obtenerPaciente',[7,25],{paciente:null},esperadoServicio(null,[consulta('fn_obtener_paciente',[7,25])]));
servicio(18,'Identificador cero no consulta','obtenerPaciente',[7,0],{},esperadoServicio({error:'ZodError',campos:['']}));

servicio(19,'Crea un paciente con datos válidos','guardarPaciente',[7,null,persona],{},esperadoServicio({idPaciente:25},[consulta('sp_guardar_paciente',[7,persona])]));
servicio(19,'Edita un paciente e incluye el identificador','guardarPaciente',[7,'25',persona],{},esperadoServicio({idPaciente:25},[consulta('sp_guardar_paciente',[7,25,persona])]));
servicio(19,'Correo inválido no consulta','guardarPaciente',[7,null,{...persona,correo:'incorrecto'}],{},esperadoServicio({error:'ZodError',campos:['correo']}));

servicio(20,'Activa el paciente','cambiarEstadoPaciente',[7,'25',{activo:true}],{},esperadoServicio({message:'Estado actualizado.'},[consulta('sp_cambiar_estado_paciente',[7,25,true])]));
servicio(20,'Desactiva el paciente','cambiarEstadoPaciente',[7,25,{activo:false}],{},esperadoServicio({message:'Estado actualizado.'},[consulta('sp_cambiar_estado_paciente',[7,25,false])]));
servicio(20,'Texto en activo no consulta','cambiarEstadoPaciente',[7,25,{activo:'si'}],{},esperadoServicio({error:'ZodError',campos:['activo']}));
