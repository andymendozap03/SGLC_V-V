import {test as prueba,expect as esperar} from '@playwright/test';

prueba('El login carga antes de la respuesta de la base y conserva los datos ante un fallo',async({page:pagina})=>{
 let liberar;const pendiente=new Promise(resolver=>liberar=resolver);let marcas=0;
 await pagina.route('**/api/**',async ruta=>{
  const destino=new URL(ruta.request().url()).pathname;
  if(destino==='/api/marca')marcas++;
  if(destino==='/api/auth/status')await pendiente;
  await ruta.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'El servicio no está disponible temporalmente.'})});
 });
 await pagina.goto('/#/login');await esperar(pagina.getByRole('heading',{name:'Ingresa a SGLC'})).toBeVisible();
 await pagina.locator('[name=nombreUsuario]').fill('usuario.sin.conexion');liberar();
 await esperar(pagina.locator('#aviso-conexion-acceso')).toContainText('no está disponible');
 await esperar(pagina.locator('[name=nombreUsuario]')).toHaveValue('usuario.sin.conexion');
 await esperar(pagina.getByRole('button',{name:'Iniciar sesión'})).toBeVisible();
 await esperar(pagina.locator('.auth-story .brand-name')).toHaveText('SGLC');
 await esperar(pagina.locator('.auth-story .tube-mark')).toHaveCount(1);
 esperar(marcas).toBe(0);
});

prueba('Registro y recuperación mantienen la identidad fija sin conexión a la base',async({page:pagina})=>{
 let marcas=0;
 await pagina.route('**/api/**',async ruta=>{if(new URL(ruta.request().url()).pathname==='/api/marca')marcas++;await ruta.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Servicio no disponible.'})});});
 for(const [ruta,titulo] of [['registro','Crea tu cuenta'],['recuperar','Olvidé mi contraseña']]){
  await pagina.goto('/#/'+ruta);await esperar(pagina.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
  await esperar(pagina.locator('.auth-story .brand-name')).toHaveText('SGLC');await esperar(pagina.locator('#aviso-conexion-acceso')).toBeVisible();
 }
 esperar(marcas).toBe(0);
});

prueba('La identidad configurada se consulta después de autenticar y se retira al salir',async({page:pagina})=>{
 let autenticado=false,marcas=0;
 const usuario={idUsuario:1,idPersona:1,nombreUsuario:'usuario',nombres:'Ana',apellidos:'Prueba',roles:['Administrador'],perfiles:[{codigo:'personal',nombre:'Personal'}],perfilActivo:'personal',requiereSeleccion:false,permisos:[{modulo:'pacientes',accion:'consultar',alcance:'todos'}]};
 await pagina.route('**/api/**',async ruta=>{
  const destino=new URL(ruta.request().url()).pathname;let respuesta={},estado=200;
  if(destino==='/api/auth/status')respuesta={necesitaAdministrador:false};
  else if(destino==='/api/auth/session'){estado=autenticado?200:401;respuesta=autenticado?usuario:{message:'Inicia sesión.'};}
  else if(destino==='/api/auth/login')autenticado=true;
  else if(destino==='/api/auth/logout')autenticado=false;
  else if(destino==='/api/marca'){esperar(autenticado).toBeTruthy();marcas++;respuesta={nombre:'Laboratorio configurado',ruc:'1234567890001',logo:'/assets/logo.svg?configurado'};}
  else if(destino==='/api/perfil')respuesta={nombres:'Ana',apellidos:'Prueba',correo:'ana@example.test',foto:null};
  else if(destino==='/api/dashboard')respuesta={cifras:[],actividad:[]};
  await ruta.fulfill({status:estado,contentType:'application/json',body:JSON.stringify(respuesta)});
 });
 await pagina.goto('/#/login');await esperar(pagina.getByRole('heading',{name:'Ingresa a SGLC'})).toBeVisible();esperar(marcas).toBe(0);
 await pagina.locator('[name=nombreUsuario]').fill('usuario');await pagina.locator('[name=contrasena]').fill('Clave ficticia!2026');await pagina.getByRole('button',{name:'Iniciar sesión'}).click();
 await esperar(pagina.getByRole('heading',{name:'Dashboard',exact:true})).toBeVisible();await esperar(pagina.locator('.sidebar .brand-name')).toHaveText('Laboratorio configurado');await esperar(pagina.locator('.sidebar .lab-logo')).toBeVisible();
 await pagina.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await esperar(pagina.getByRole('heading',{name:'Ingresa a SGLC'})).toBeVisible();
 await esperar(pagina.locator('.auth-story .lab-logo')).toHaveCount(0);await esperar(pagina.locator('.auth-story .tube-mark')).toHaveCount(1);await esperar(pagina).toHaveTitle('SGLC · Laboratorio clínico');
});

prueba('Una base sin usuarios sigue dirigiendo al registro inicial',async({page:pagina})=>{
 await pagina.route('**/api/**',async ruta=>{const inicial=new URL(ruta.request().url()).pathname==='/api/auth/status';await ruta.fulfill({status:inicial?200:401,contentType:'application/json',body:JSON.stringify(inicial?{necesitaAdministrador:true}:{message:'Inicia sesión.'})});});
 await pagina.goto('/');await esperar(pagina.getByRole('heading',{name:'Configura tu laboratorio'})).toBeVisible();await esperar(pagina.getByRole('button',{name:'Crear cuenta de administrador'})).toBeVisible();await esperar(pagina.locator('.auth-story .brand-name')).toHaveText('SGLC');
});
