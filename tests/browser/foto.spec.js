import {test as prueba,expect as esperar} from '@playwright/test';

prueba('La foto se actualiza en perfil, menú, cabecera y dashboard y permanece al recargar',async({page:pagina})=>{
 let version=0;
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6YQAAAAASUVORK5CYII=','base64');
 const usuario={idUsuario:1,idPersona:1,nombreUsuario:'ana',nombres:'Ana',apellidos:'Prueba',roles:['Administrador'],perfiles:[{codigo:'personal',nombre:'Personal'}],perfilActivo:'personal',requiereSeleccion:false,permisos:[]};
 await pagina.route('**/api/**',async ruta=>{
  const destino=new URL(ruta.request().url()).pathname;
  let respuesta={};
  if(destino==='/api/auth/status')respuesta={necesitaAdministrador:false};
  else if(destino==='/api/auth/session')respuesta=usuario;
  else if(destino==='/api/marca')respuesta={nombre:'Laboratorio',ruc:'1234567890001',logo:null};
  else if(destino==='/api/perfil')respuesta={...usuario,tipoDocumento:'otro',numeroDocumento:'DEMO1',fechaNacimiento:'2000-01-01',sexo:'femenino',correo:'ana@example.test',foto:version?'/api/perfil/foto?v='+version:null};
  else if(destino==='/api/dashboard')respuesta={cifras:[],actividad:[]};
  else if(destino==='/api/perfil/foto'){
   if(ruta.request().method()==='PUT'){version++;respuesta={message:'Imagen actualizada.'};}
   else{return ruta.fulfill({status:200,contentType:'image/png',body:png,headers:{'Cache-Control':'private, no-store'}});}
  }
  await ruta.fulfill({status:200,contentType:'application/json',body:JSON.stringify(respuesta)});
 });
 const comprobar=async(cantidad)=>{
  const fotos=pagina.locator('[data-foto-usuario] img');
  await esperar(fotos).toHaveCount(cantidad);
  for(const foto of await fotos.all()){
   await esperar(foto).toHaveAttribute('src','/api/perfil/foto?v='+version);
   await esperar(foto).toBeVisible();
   await esperar.poll(()=>foto.evaluate(i=>i.complete&&i.naturalWidth>0)).toBeTruthy();
  }
 };
 await pagina.goto('/#/perfil');
 await esperar(pagina.locator('#archivo-foto')).toBeAttached();
 await esperar(pagina.locator('[data-foto-usuario] img')).toHaveCount(0);
 await pagina.locator('#archivo-foto').setInputFiles({name:'foto.png',mimeType:'image/png',buffer:png});
 await comprobar(3);
 await pagina.locator('.sidebar a[href="#/inicio"]').first().click();
 await esperar(pagina.getByRole('heading',{name:'Dashboard',exact:true})).toBeVisible();
 await comprobar(3);
 await pagina.reload();await comprobar(3);
 await pagina.locator('.user-profile').click();
 await esperar(pagina.locator('#archivo-foto')).toBeAttached();
 await pagina.locator('#archivo-foto').setInputFiles({name:'foto.png',mimeType:'image/png',buffer:png});
 await esperar.poll(()=>version).toBe(2);
 await comprobar(3);
 await pagina.locator('.sidebar a[href="#/inicio"]').first().click();await comprobar(3);
});
