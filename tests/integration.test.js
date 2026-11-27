import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createApp } from '../src/app.js';
import { createPool } from '../src/db.js';
const pool=createPool();let server,base,adminCookie,patientCookie,adminId,patientId;
const secret='integration-only-secret-that-is-long-enough-2026';
const person=(n)=>({tipoDocumento:'otro',numeroDocumento:'TEST'+n,nombres:'Paciente '+n,apellidos:'Prueba',fechaNacimiento:'2000-02-29',sexo:'no_informado',correo:`test${n}@example.test`,telefono:'0991234567',direccion:'Quevedo'});
async function request(path,{cookie,method='GET',body,origin='http://localhost:3100'}={}) {
 const res=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',origin,...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});
 return {status:res.status,data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
}
before(async()=>{
 const db=(await pool.query('select current_database() db')).rows[0].db;
 assert.ok(db.startsWith('medilab_test'),'Solo se permite una base de pruebas');
 await pool.query('TRUNCATE public."Persona",public."Usuario",public."Auditoria" RESTART IDENTITY CASCADE');
 await pool.query(await readFile(new URL('../sql/02_procedimientos.sql',import.meta.url),'utf8'));
 server=createApp({pool,secret,origin:'http://localhost:3100',rateLimits:false}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));base=`http://127.0.0.1:${server.address().port}`;
});
after(async()=>{if(server) await new Promise(r=>server.close(r));await pool.end();});
test('Primer registro concurrente: exactamente un administrador; siguientes son pacientes',async()=>{
 assert.equal((await request('/auth/status')).data.necesitaAdministrador,true);
 const register=n=>request('/auth/register',{method:'POST',body:{...person(n),nombreUsuario:'usuario'+n,contrasena:'PasswordSeguro123',confirmarContrasena:'PasswordSeguro123'}});
 const results=await Promise.all([register(1),register(2)]);
 assert.ok(results.every(r=>r.status===201),JSON.stringify(results));
 assert.equal(results.filter(r=>r.data.esAdministrador).length,1);
 adminCookie=results.find(r=>r.data.esAdministrador).cookie;patientCookie=results.find(r=>!r.data.esAdministrador).cookie;
 adminId=(await request('/auth/session',{cookie:adminCookie})).data.idUsuario;
 patientId=(await request('/auth/session',{cookie:patientCookie})).data.idUsuario;
 assert.equal((await request('/auth/status')).data.necesitaAdministrador,false);
 const account=(await pool.query('SELECT "contrasenaHash" FROM public."Usuario" LIMIT 1')).rows[0];
 assert.match(account.contrasenaHash,/^\$2[aby]\$12\$/);
});
test('Login, credenciales incorrectas, cookie HttpOnly y peticiones sin sesión',async()=>{
 assert.equal((await request('/pacientes')).status,401);
 assert.equal((await request('/auth/login',{method:'POST',body:{nombreUsuario:'usuario1',contrasena:'mal'}})).status,401);
 const res=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json',origin:'http://localhost:3100'},body:JSON.stringify({nombreUsuario:'USUARIO1',contrasena:'PasswordSeguro123'})});
 assert.equal(res.status,200);assert.match(res.headers.get('set-cookie'),/HttpOnly/);assert.match(res.headers.get('set-cookie'),/SameSite=Strict/);
});
test('Pacientes: crear, buscar, editar y baja sin borrar; auditoria',async()=>{
 const create=await request('/pacientes',{cookie:adminCookie,method:'POST',body:person(3)});assert.equal(create.status,201,JSON.stringify(create));
 const id=create.data.idPaciente;
 const list=await request('/pacientes?q=TEST3',{cookie:adminCookie});assert.equal(list.data.total,1);assert.equal(list.data.items[0].idPaciente,id);
 assert.equal((await request('/pacientes/'+id,{cookie:adminCookie,method:'PUT',body:{...person(3),telefono:'0999999999'}})).status,200);
 assert.equal((await request('/pacientes/'+id,{cookie:adminCookie})).data.telefono,'0999999999');
 assert.equal((await request(`/pacientes/${id}/estado`,{cookie:adminCookie,method:'PATCH',body:{activo:false}})).status,200);
 assert.equal((await request('/pacientes/'+id,{cookie:adminCookie})).data.activo,false);
 assert.equal((await request('/pacientes',{cookie:adminCookie})).data.total,2);
 const audit=(await pool.query('SELECT count(*)::int n FROM public."Auditoria" WHERE entidad=\'Paciente\'')).rows[0];assert.equal(audit.n,3);
});
test('Paciente solo ve/edita sus datos; servidor y SQL bloquean escalada de permisos',async()=>{
 const own=await request('/pacientes',{cookie:patientCookie});assert.equal(own.data.total,1);const id=own.data.items[0].idPaciente;
 assert.equal((await request('/pacientes',{cookie:patientCookie,method:'POST',body:person(4)})).status,403);
 assert.equal((await request(`/pacientes/${id}/estado`,{cookie:patientCookie,method:'PATCH',body:{activo:false}})).status,403);
 const all=await request('/pacientes',{cookie:adminCookie});const other=all.data.items.find(p=>p.idPaciente!==id);
 assert.equal((await request('/pacientes/'+other.idPaciente,{cookie:patientCookie})).status,404);
 assert.equal((await request('/pacientes/'+other.idPaciente,{cookie:patientCookie,method:'PUT',body:person(5)})).status,403);
 await assert.rejects(pool.query('CALL public.sp_guardar_paciente($1,$2,$3::jsonb,NULL::integer)',[patientId,other.idPaciente,JSON.stringify(person(5))]),{code:'42501'});
 const old=(await request('/pacientes/'+id,{cookie:patientCookie})).data;
 const data=Object.fromEntries(Object.keys(person(1)).map(k=>[k,old[k]||'']));data.direccion='Nueva dirección';
 assert.equal((await request('/pacientes/'+id,{cookie:patientCookie,method:'PUT',body:data})).status,200);
});
test('Validacion, duplicados y protección frente a solicitudes de otro origen',async()=>{
 assert.equal((await request('/pacientes',{cookie:adminCookie,method:'POST',body:{...person(6),tipoDocumento:'cedula',numeroDocumento:'1710034066'}})).status,400);
 await assert.rejects(pool.query('CALL public.sp_validar_persona($1::jsonb)',[JSON.stringify({...person(6),tipoDocumento:'cedula',numeroDocumento:'1710034066'})]),{code:'22023'});
 const valid=await pool.query("SELECT public.fn_cedula_ecuador_valida('1710034065') AS ok");assert.equal(valid.rows[0].ok,true);
 assert.equal((await request('/pacientes',{cookie:adminCookie,method:'POST',body:{...person(6),fechaNacimiento:'2023-02-29'}})).status,400);
 assert.equal((await request('/pacientes',{cookie:adminCookie,method:'POST',body:person(3)})).status,409);
 assert.equal((await request('/pacientes',{cookie:adminCookie,method:'POST',body:person(6),origin:'https://evil.example'})).status,403);
 assert.equal((await request('/pacientes?q=%27%3B%20DROP%20TABLE%20Persona%3B--',{cookie:adminCookie})).status,200);
});
test('Buscar Persona por documento requiere permisos y permite reutilizarla sin duplicar',async()=>{
 const query='/personas/por-documento?tipoDocumento=cedula&numeroDocumento=1710034065';
 assert.equal((await request(query)).status,401);
 assert.equal((await request(query,{cookie:patientCookie})).status,403);
 await assert.rejects(pool.query('SELECT public.fn_persona_por_documento($1,$2,$3)',[patientId,'cedula','1710034065']),{code:'42501'});
 assert.equal((await request(query,{cookie:adminCookie})).data.persona,null);
 const personData={...person(7),tipoDocumento:'cedula',numeroDocumento:'1710034065'};
 const inserted=await pool.query('INSERT INTO public."Persona" ("tipoDocumento","numeroDocumento",nombres,apellidos,"fechaNacimiento",sexo,correo,"creadoEn",activo) VALUES ($1,$2,$3,$4,$5,$6,$7,localtimestamp,true) RETURNING "idPersona"',[personData.tipoDocumento,personData.numeroDocumento,personData.nombres,personData.apellidos,personData.fechaNacimiento,personData.sexo,personData.correo]);
 const found=(await request(query,{cookie:adminCookie})).data.persona;assert.equal(found.idPersona,inserted.rows[0].idPersona);assert.equal(found.correo,personData.correo);assert.equal(found.idPaciente,null);
 const created=await request('/pacientes',{cookie:adminCookie,method:'POST',body:personData});assert.equal(created.status,201);
 const again=(await request(query,{cookie:adminCookie})).data.persona;assert.equal(again.idPersona,found.idPersona);assert.equal(again.idPaciente,created.data.idPaciente);
 const count=await pool.query('SELECT count(*)::int n FROM public."Persona" WHERE "numeroDocumento"=$1',[personData.numeroDocumento]);assert.equal(count.rows[0].n,1);
});
test('Permisos se consultan en vivo y el cierre de sesión invalida el token',async()=>{
 const role=(await pool.query('SELECT "idRol" FROM public."Rol" WHERE codigo=\'paciente\'')).rows[0].idRol;
 await pool.query('UPDATE public."Rol" SET activo=false WHERE "idRol"=$1',[role]);
 assert.equal((await request('/pacientes',{cookie:patientCookie})).status,403);
 await pool.query('UPDATE public."Rol" SET activo=true WHERE "idRol"=$1',[role]);
 assert.equal((await request('/auth/logout',{cookie:patientCookie,method:'POST',body:{}})).status,200);
 assert.equal((await request('/auth/session',{cookie:patientCookie})).status,401);
});
