import prueba from 'node:test';
import comprobar from 'node:assert/strict';
import { crearAplicacion } from '../src/app.js';
prueba('Corregir formularios no bloquea el registro; login no comparte su contador',async()=>{
 let llamadas=0;
 const conexiones={query:async consultaSql=>{ if(consultaSql.includes('sp_registrar_usuario')){llamadas++;return{rows:[{p_id_usuario:1,p_es_administrador:true}]};}if(consultaSql.includes('fn_usuario_login'))return{rows:[{usuario:null}]};throw new Error('Consulta inesperada'); }};
 const servidor=crearAplicacion({conexiones,secreto:'registration-regression-test-secret-2026'}).listen(0,'127.0.0.1');
 await new Promise(resolver=>servidor.once('listening',resolver));const direccionBase=`http://127.0.0.1:${servidor.address().port}/api/auth`;
 const enviar=(ruta,cuerpo)=>fetch(direccionBase+ruta,{method:'POST',headers:{'Content-Type':'application/json',origin:'http://localhost:3000'},body:JSON.stringify(cuerpo)});
 const datos={tipoDocumento:'cedula',numeroDocumento:'1710034065',nombres:'Ana',apellidos:'Prueba',fechaNacimiento:'2000-01-01',sexo:'femenino',nombreUsuario:'ana',contrasena:'Mi clave!2026ñ',confirmarContrasena:'Mi clave!2026ñ'};
 try {
  for(let indice=0;indice<25;indice++) comprobar.equal((await enviar('/register',{...datos,confirmarContrasena:'distinta'})).status,400);
  for(let indice=0;indice<20;indice++) comprobar.equal((await enviar('/login',{nombreUsuario:'ana',contrasena:'incorrecta'})).status,401);
  comprobar.equal((await enviar('/login',{nombreUsuario:'ana',contrasena:'incorrecta'})).status,429);
  const resultado=await enviar('/register',datos);comprobar.equal(resultado.status,201,await resultado.text());comprobar.equal(llamadas,1);
 } finally { await new Promise(resolver=>servidor.close(resolver)); }
});
