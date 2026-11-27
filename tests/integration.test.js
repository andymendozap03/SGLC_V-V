import prueba, { before as antes, after as despues } from 'node:test';
import comprobar from 'node:assert/strict';
import { readFile as leerArchivo } from 'node:fs/promises';
import { crearAplicacion } from '../src/app.js';
import { crearGrupoConexiones } from '../src/db.js';
const conexiones=crearGrupoConexiones();let servidor,direccionBase,cookieAdministrador,cookiePaciente,idAdministrador,idPaciente;
const secreto='integration-only-secret-that-is-long-enough-2026';
const persona=(numeroPrueba)=>({tipoDocumento:'otro',numeroDocumento:'TEST'+numeroPrueba,nombres:'Paciente '+numeroPrueba,apellidos:'Prueba',fechaNacimiento:'2000-02-29',sexo:'no_informado',correo:`test${numeroPrueba}@example.test`,telefono:'0991234567',direccion:'Quevedo'});
async function solicitud(rutaDestino,{cookie: cookieSesion,method: metodo='GET',body: cuerpo,origin: origen='http://localhost:3100'}={}) {
 const respuestaHttp=await fetch(direccionBase+'/api'+rutaDestino,{method: metodo,headers:{'Content-Type':'application/json',origin: origen,...(cookieSesion?{cookie: cookieSesion}:{})},body:cuerpo?JSON.stringify(cuerpo):undefined});
 return {status:respuestaHttp.status,data:await respuestaHttp.json(),cookie:respuestaHttp.headers.get('set-cookie')?.split(';')[0]};
}
antes(async()=>{
 const baseDatos=(await conexiones.query('select current_database() db')).rows[0].db;
 comprobar.ok(baseDatos.startsWith('medilab_test'),'Solo se permite una base de pruebas');
 await conexiones.query('TRUNCATE public."Persona",public."Usuario",public."Auditoria" RESTART IDENTITY CASCADE');
 await conexiones.query(await leerArchivo(new URL('../sql/02_procedimientos.sql',import.meta.url),'utf8'));
 servidor=crearAplicacion({conexiones,secreto,origen:'http://localhost:3100',limitarIntentos:false}).listen(0,'127.0.0.1');
 await new Promise(resolver=>servidor.once('listening',resolver));direccionBase=`http://127.0.0.1:${servidor.address().port}`;
});
despues(async()=>{if(servidor) await new Promise(resolver=>servidor.close(resolver));await conexiones.end();});
prueba('Primer registro concurrente: exactamente un administrador; siguientes son pacientes',async()=>{
 comprobar.equal((await solicitud('/auth/status')).data.necesitaAdministrador,true);
 const registrar=numeroPrueba=>solicitud('/auth/register',{method:'POST',body:{...persona(numeroPrueba),nombreUsuario:'usuario'+numeroPrueba,contrasena:'PasswordSeguro123',confirmarContrasena:'PasswordSeguro123'}});
 const resultados=await Promise.all([registrar(1),registrar(2)]);
 comprobar.ok(resultados.every(resolver=>resolver.status===201),JSON.stringify(resultados));
 comprobar.equal(resultados.filter(resolver=>resolver.data.esAdministrador).length,1);
 cookieAdministrador=resultados.find(resolver=>resolver.data.esAdministrador).cookie;cookiePaciente=resultados.find(resolver=>!resolver.data.esAdministrador).cookie;
 idAdministrador=(await solicitud('/auth/session',{cookie:cookieAdministrador})).data.idUsuario;
 idPaciente=(await solicitud('/auth/session',{cookie:cookiePaciente})).data.idUsuario;
 comprobar.equal((await solicitud('/auth/status')).data.necesitaAdministrador,false);
 const cuenta=(await conexiones.query('SELECT "contrasenaHash" FROM public."Usuario" LIMIT 1')).rows[0];
 comprobar.match(cuenta.contrasenaHash,/^\$2[aby]\$12\$/);
});
prueba('Login, credenciales incorrectas, cookie HttpOnly y peticiones sin sesión',async()=>{
 comprobar.equal((await solicitud('/pacientes')).status,401);
 comprobar.equal((await solicitud('/auth/login',{method:'POST',body:{nombreUsuario:'usuario1',contrasena:'mal'}})).status,401);
 const respuestaHttp=await fetch(direccionBase+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json',origin:'http://localhost:3100'},body:JSON.stringify({nombreUsuario:'USUARIO1',contrasena:'PasswordSeguro123'})});
 comprobar.equal(respuestaHttp.status,200);comprobar.match(respuestaHttp.headers.get('set-cookie'),/HttpOnly/);comprobar.match(respuestaHttp.headers.get('set-cookie'),/SameSite=Strict/);
});
prueba('Pacientes: crear, buscar, editar y baja sin borrar; auditoria',async()=>{
 const creacion=await solicitud('/pacientes',{cookie:cookieAdministrador,method:'POST',body:persona(3)});comprobar.equal(creacion.status,201,JSON.stringify(creacion));
 const identificador=creacion.data.idPaciente;
 const lista=await solicitud('/pacientes?q=TEST3',{cookie:cookieAdministrador});comprobar.equal(lista.data.total,1);comprobar.equal(lista.data.items[0].idPaciente,identificador);
 comprobar.equal((await solicitud('/pacientes/'+identificador,{cookie:cookieAdministrador,method:'PUT',body:{...persona(3),telefono:'0999999999'}})).status,200);
 comprobar.equal((await solicitud('/pacientes/'+identificador,{cookie:cookieAdministrador})).data.telefono,'0999999999');
 comprobar.equal((await solicitud(`/pacientes/${identificador}/estado`,{cookie:cookieAdministrador,method:'PATCH',body:{activo:false}})).status,200);
 comprobar.equal((await solicitud('/pacientes/'+identificador,{cookie:cookieAdministrador})).data.activo,false);
 comprobar.equal((await solicitud('/pacientes',{cookie:cookieAdministrador})).data.total,2);
 const auditoria=(await conexiones.query('SELECT count(*)::int n FROM public."Auditoria" WHERE entidad=\'Paciente\'')).rows[0];comprobar.equal(auditoria.n,3);
});
prueba('Paciente solo ve/edita sus datos; servidor y SQL bloquean escalada de permisos',async()=>{
 const propio=await solicitud('/pacientes',{cookie:cookiePaciente});comprobar.equal(propio.data.total,1);const identificador=propio.data.items[0].idPaciente;
 comprobar.equal((await solicitud('/pacientes',{cookie:cookiePaciente,method:'POST',body:persona(4)})).status,403);
 comprobar.equal((await solicitud(`/pacientes/${identificador}/estado`,{cookie:cookiePaciente,method:'PATCH',body:{activo:false}})).status,403);
 const todos=await solicitud('/pacientes',{cookie:cookieAdministrador});const otro=todos.data.items.find(permiso=>permiso.idPaciente!==identificador);
 comprobar.equal((await solicitud('/pacientes/'+otro.idPaciente,{cookie:cookiePaciente})).status,404);
 comprobar.equal((await solicitud('/pacientes/'+otro.idPaciente,{cookie:cookiePaciente,method:'PUT',body:persona(5)})).status,403);
 await comprobar.rejects(conexiones.query('CALL public.sp_guardar_paciente($1,$2,$3::jsonb,NULL::integer)',[idPaciente,otro.idPaciente,JSON.stringify(persona(5))]),{code:'42501'});
 const anterior=(await solicitud('/pacientes/'+identificador,{cookie:cookiePaciente})).data;
 const datos=Object.fromEntries(Object.keys(persona(1)).map(clave=>[clave,anterior[clave]||'']));datos.direccion='Nueva dirección';
 comprobar.equal((await solicitud('/pacientes/'+identificador,{cookie:cookiePaciente,method:'PUT',body:datos})).status,200);
});
prueba('Validacion, duplicados y protección frente a solicitudes de otro origen',async()=>{
 comprobar.equal((await solicitud('/pacientes',{cookie:cookieAdministrador,method:'POST',body:{...persona(6),tipoDocumento:'cedula',numeroDocumento:'1710034066'}})).status,400);
 await comprobar.rejects(conexiones.query('CALL public.sp_validar_persona($1::jsonb)',[JSON.stringify({...persona(6),tipoDocumento:'cedula',numeroDocumento:'1710034066'})]),{code:'22023'});
 const valido=await conexiones.query("SELECT public.fn_cedula_ecuador_valida('1710034065') AS ok");comprobar.equal(valido.rows[0].ok,true);
 comprobar.equal((await solicitud('/pacientes',{cookie:cookieAdministrador,method:'POST',body:{...persona(6),fechaNacimiento:'2023-02-29'}})).status,400);
 comprobar.equal((await solicitud('/pacientes',{cookie:cookieAdministrador,method:'POST',body:persona(3)})).status,409);
 comprobar.equal((await solicitud('/pacientes',{cookie:cookieAdministrador,method:'POST',body:persona(6),origin:'https://evil.example'})).status,403);
 comprobar.equal((await solicitud('/pacientes?q=%27%3B%20DROP%20TABLE%20Persona%3B--',{cookie:cookieAdministrador})).status,200);
});
prueba('Buscar Persona por documento requiere permisos y permite reutilizarla sin duplicar',async()=>{
 const consulta='/personas/por-documento?tipoDocumento=cedula&numeroDocumento=1710034065';
 comprobar.equal((await solicitud(consulta)).status,401);
 comprobar.equal((await solicitud(consulta,{cookie:cookiePaciente})).status,403);
 await comprobar.rejects(conexiones.query('SELECT public.fn_persona_por_documento($1,$2,$3)',[idPaciente,'cedula','1710034065']),{code:'42501'});
 comprobar.equal((await solicitud(consulta,{cookie:cookieAdministrador})).data.persona,null);
 const datosPersona={...persona(7),tipoDocumento:'cedula',numeroDocumento:'1710034065'};
 const insertado=await conexiones.query('INSERT INTO public."Persona" ("tipoDocumento","numeroDocumento",nombres,apellidos,"fechaNacimiento",sexo,correo,"creadoEn",activo) VALUES ($1,$2,$3,$4,$5,$6,$7,localtimestamp,true) RETURNING "idPersona"',[datosPersona.tipoDocumento,datosPersona.numeroDocumento,datosPersona.nombres,datosPersona.apellidos,datosPersona.fechaNacimiento,datosPersona.sexo,datosPersona.correo]);
 const encontrado=(await solicitud(consulta,{cookie:cookieAdministrador})).data.persona;comprobar.equal(encontrado.idPersona,insertado.rows[0].idPersona);comprobar.equal(encontrado.correo,datosPersona.correo);comprobar.equal(encontrado.idPaciente,null);
 const creado=await solicitud('/pacientes',{cookie:cookieAdministrador,method:'POST',body:datosPersona});comprobar.equal(creado.status,201);
 const nuevaConsulta=(await solicitud(consulta,{cookie:cookieAdministrador})).data.persona;comprobar.equal(nuevaConsulta.idPersona,encontrado.idPersona);comprobar.equal(nuevaConsulta.idPaciente,creado.data.idPaciente);
 const cantidad=await conexiones.query('SELECT count(*)::int n FROM public."Persona" WHERE "numeroDocumento"=$1',[datosPersona.numeroDocumento]);comprobar.equal(cantidad.rows[0].n,1);
});
prueba('Permisos se consultan en vivo y el cierre de sesión invalida el token',async()=>{
 const rol=(await conexiones.query('SELECT "idRol" FROM public."Rol" WHERE codigo=\'paciente\'')).rows[0].idRol;
 await conexiones.query('UPDATE public."Rol" SET activo=false WHERE "idRol"=$1',[rol]);
 comprobar.equal((await solicitud('/pacientes',{cookie:cookiePaciente})).status,403);
 await conexiones.query('UPDATE public."Rol" SET activo=true WHERE "idRol"=$1',[rol]);
 comprobar.equal((await solicitud('/auth/logout',{cookie:cookiePaciente,method:'POST',body:{}})).status,200);
 comprobar.equal((await solicitud('/auth/session',{cookie:cookiePaciente})).status,401);
});
