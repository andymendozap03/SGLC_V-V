import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
test('Corregir formularios no bloquea el registro; login no comparte su contador',async()=>{
 let calls=0;
 const pool={query:async sql=>{ if(sql.includes('sp_registrar_usuario')){calls++;return{rows:[{p_id_usuario:1,p_es_administrador:true}]};}if(sql.includes('fn_usuario_login'))return{rows:[{usuario:null}]};throw new Error('Consulta inesperada'); }};
 const server=createApp({pool,secret:'registration-regression-test-secret-2026'}).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));const base=`http://127.0.0.1:${server.address().port}/api/auth`;
 const post=(route,body)=>fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json',origin:'http://localhost:3000'},body:JSON.stringify(body)});
 const data={tipoDocumento:'cedula',numeroDocumento:'1710034065',nombres:'Ana',apellidos:'Prueba',fechaNacimiento:'2000-01-01',sexo:'femenino',nombreUsuario:'ana',contrasena:'Mi clave!2026ñ',confirmarContrasena:'Mi clave!2026ñ'};
 try {
  for(let i=0;i<25;i++) assert.equal((await post('/register',{...data,confirmarContrasena:'distinta'})).status,400);
  for(let i=0;i<20;i++) assert.equal((await post('/login',{nombreUsuario:'ana',contrasena:'incorrecta'})).status,401);
  assert.equal((await post('/login',{nombreUsuario:'ana',contrasena:'incorrecta'})).status,429);
  const result=await post('/register',data);assert.equal(result.status,201,await result.text());assert.equal(calls,1);
 } finally { await new Promise(r=>server.close(r)); }
});
