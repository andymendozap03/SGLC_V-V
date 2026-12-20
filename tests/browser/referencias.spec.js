import {test as prueba,expect as esperar} from '@playwright/test';
const usuario={idUsuario:1,idPersona:1,nombres:'Ana',apellidos:'Paredes',nombreUsuario:'ana',roles:['Administrador'],perfilActivo:'personal',perfiles:[{codigo:'personal',nombre:'Personal'}],permisos:['examenes','usuarios','pacientes'].flatMap(modulo=>['consultar','crear','editar','activar'].map(accion=>({modulo,accion,alcance:'todos'})))};
const perfil={...usuario,tipoDocumento:'otro',numeroDocumento:'AB12',fechaNacimiento:'2000-01-01',sexo:'femenino',foto:null};
async function preparar(pagina,gestionar){
 await pagina.route('**/api/**',async ruta=>{
  const url=new URL(ruta.request().url());let r;
  if(url.pathname==='/api/auth/status')r={necesitaAdministrador:false};
  else if(url.pathname==='/api/auth/session')r=usuario;
  else if(url.pathname==='/api/perfil')r=perfil;
  else if(url.pathname==='/api/marca')r={nombre:'Laboratorio',logo:null};
  else r=await gestionar(ruta,url);
  await ruta.fulfill({status:200,contentType:'application/json',body:JSON.stringify(r??{})});
 });
}
prueba('El editor envía varias referencias estructuradas y permite probar las guardadas',async({page:pagina})=>{
 let enviado;
 let examen={idExamen:1,codigo:'REF',nombre:'Parámetro de prueba',categoria:'Pruebas',idCategoriaExamen:1,precioActual:'3.5000',activo:true,indicaciones:'',parametros:[{idParametroExamen:1,nombre:'Valor',tipoValor:'numerico',unidad:'U',referenciaTexto:'',obligatorio:true,activo:true,referencias:[]}]};
 await preparar(pagina,async(ruta,url)=>{
  if(url.pathname==='/api/examenes/catalogos')return {categorias:[{idCategoriaExamen:1,nombre:'Pruebas'}]};
  if(url.pathname==='/api/examenes')return {items:[examen],total:1};
  if(url.pathname==='/api/examenes/1'){enviado=ruta.request().postDataJSON();examen={...examen,...enviado};return {id:1};}
  if(url.pathname.endsWith('/referencia/evaluar'))return {estado:'seleccionada',message:'Referencia seleccionada.',referencia:{limiteInferior:'-1.2500',limiteSuperior:'20.5000',unidad:'U',fuente:'Protocolo interno'}};
 });
 await pagina.goto('/#/examenes');await pagina.getByRole('button',{name:'Editar',exact:true}).click();
 await pagina.getByRole('tab',{name:/Parámetros/}).click();await pagina.locator('[data-referencias]').click();
 await pagina.locator('[data-agregar-referencia]').click();
 await pagina.locator('.reference-card [data-r=fuente]').fill('Protocolo interno');
 await pagina.locator('.reference-card [data-r=sexoAplicable]').selectOption('femenino');
 await pagina.locator('.reference-card [data-r=edadDesde]').fill('18');await pagina.locator('.reference-card [data-r=edadHasta]').fill('65');
 await pagina.locator('.reference-card [data-r=limiteInferior]').fill('-1.2500');await pagina.locator('.reference-card [data-r=limiteSuperior]').fill('20.5000');
 await pagina.getByRole('button',{name:'Guardar',exact:true}).click();
 await esperar.poll(()=>enviado?.parametros[0].referencias.length).toBe(1);
 esperar(enviado.parametros[0].referencias[0]).toMatchObject({sexoAplicable:'femenino',edadDesde:18,edadHasta:65,limiteInferior:'-1.2500',limiteSuperior:'20.5000',fuente:'Protocolo interno'});
 await pagina.getByRole('button',{name:'Editar',exact:true}).click();await pagina.getByRole('tab',{name:/Parámetros/}).click();await pagina.locator('[data-referencias]').click();
 await pagina.locator('.reference-preview>summary').click();await pagina.locator('[data-r=fechaNacimiento]').fill('2000-01-01');await pagina.locator('[data-r=fechaMuestra]').fill('2026-01-01');
 await pagina.locator('[data-evaluar]').click();await esperar(pagina.locator('[data-evaluacion]')).toContainText('Referencia seleccionada');
});
prueba('Usuarios inicia en Personal y permite saltar de página con cursor bloqueado en los extremos',async({page:pagina})=>{
 let ultima;
 await preparar(pagina,async(ruta,url)=>{
  if(url.pathname==='/api/usuarios/catalogos')return {roles:[]};
  if(url.pathname==='/api/usuarios'){
   ultima=url;const esPersonal=url.searchParams.get('tipo')==='personal';
   return {total:esPersonal?1:100001,items:[{...perfil,idUsuario:1,roles:[{nombre:esPersonal?'Administrador':'Paciente'}],esPersonal,activo:true}]};
  }
 });
 await pagina.goto('/#/usuarios');await esperar(pagina.locator('[name=tipo]')).toHaveValue('personal');
 await esperar(pagina.locator('#siguiente')).toBeDisabled();await esperar(pagina.locator('#siguiente')).toHaveCSS('cursor','not-allowed');
 await pagina.locator('[name=tipo]').selectOption('pacientes');await esperar(pagina.locator('#ir-pagina-gestion')).toBeEnabled();
 await pagina.locator('#ir-pagina-gestion').fill('9999');await pagina.locator('#ir-pagina-gestion').press('Enter');
 await esperar.poll(()=>ultima?.searchParams.get('page')).toBe('9999');
 await esperar(pagina.locator('#ir-pagina-gestion')).toHaveValue('9999');
 await pagina.locator('#ir-pagina-gestion').fill('10001');await pagina.locator('#ir-pagina-gestion').press('Enter');await esperar(pagina.locator('#siguiente')).toBeDisabled();
 await esperar(pagina.locator('#anterior')).toBeEnabled();
});

prueba('Pacientes permite escribir una página y bloquea avanzar en la última',async({page:pagina})=>{
 let ultima;
 await preparar(pagina,async(ruta,url)=>{
  if(url.pathname==='/api/pacientes'){ultima=url;return {total:100003,items:[{...perfil,idPaciente:1,activo:true,telefono:''}]};}
 });
 await pagina.goto('/#/pacientes');await esperar(pagina.locator('#ir-pagina-pacientes')).toBeEnabled();
 await esperar(pagina.locator('#previous')).toBeDisabled();await esperar(pagina.locator('#previous')).toHaveCSS('cursor','not-allowed');
 await pagina.locator('#ir-pagina-pacientes').fill('10001');await pagina.locator('#ir-pagina-pacientes').press('Enter');
 await esperar.poll(()=>ultima?.searchParams.get('page')).toBe('10001');await esperar(pagina.locator('#next')).toBeDisabled();
 await esperar(pagina.locator('#next')).toHaveCSS('cursor','not-allowed');await esperar(pagina.locator('#previous')).toBeEnabled();
 await pagina.locator('#previous').click();await esperar.poll(()=>ultima?.searchParams.get('page')).toBe('10000');
});
