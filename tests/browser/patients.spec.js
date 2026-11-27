import { test as prueba,expect as esperar } from '@playwright/test';
import { crearGrupoConexiones } from '../../src/db.js';
import { readFile as leerArchivo } from 'node:fs/promises';
prueba.beforeAll(async()=>{
 process.loadEnvFile('.env.test');const conexiones=crearGrupoConexiones();
 try {
 const baseDatos=(await conexiones.query('select current_database() db')).rows[0].db;
 if(!baseDatos.startsWith('medilab_test')) throw new Error('Solo base temporal de pruebas');
 await conexiones.query('TRUNCATE public."Persona",public."Usuario",public."Auditoria" RESTART IDENTITY CASCADE');
 await conexiones.query(await leerArchivo(new URL('../../sql/02_procedimientos.sql',import.meta.url),'utf8'));
 await conexiones.query(`INSERT INTO public."Persona" ("tipoDocumento","numeroDocumento",nombres,apellidos,"fechaNacimiento",sexo,direccion,telefono,correo,"creadoEn",activo) VALUES ('cedula','1710034065','Lucía','Vera','2001-04-10','femenino','Quevedo','0991234567','lucia@example.test',localtimestamp,true)`);
 } finally { await conexiones.end(); }
});
async function completarPersona(pagina,documento,nombresCampos='Andy') {
 await pagina.locator('[name=tipoDocumento]').selectOption('otro');
 await pagina.locator('[name=numeroDocumento]').fill(documento);await pagina.locator('[name=nombres]').fill(nombresCampos);await pagina.locator('[name=apellidos]').fill('Mendoza');await pagina.locator('[name=fechaNacimiento]').fill('2000-05-20');await pagina.locator('[name=sexo]').selectOption('masculino');
}
prueba('Registro inicial, pacientes y visualizacion en escritorio y movil',async({page: pagina})=>{
 await pagina.goto('/');await esperar(pagina.getByRole('heading',{name:'Configura tu laboratorio'})).toBeVisible();
 await completarPersona(pagina,'TEST001');await pagina.locator('[name=nombreUsuario]').fill('administrador');await pagina.locator('[name=contrasena]').fill('PasswordSeguro123');await pagina.locator('[name=confirmarContrasena]').fill('PasswordSeguro123');await pagina.getByRole('button',{name:'Crear cuenta de administrador'}).click();
 await esperar(pagina.getByRole('heading',{name:'Pacientes',exact:true})).toBeVisible();
 await pagina.getByRole('button',{name:'Nuevo paciente'}).click();await completarPersona(pagina,'TEST002','María');await pagina.locator('[name=correo]').fill('maria@example.test');await pagina.getByRole('button',{name:'Guardar paciente'}).click();
 await esperar(pagina.getByRole('cell',{name:'TEST002',exact:true})).toBeVisible();
 await pagina.getByRole('button',{name:'Editar de María Mendoza'}).click();await pagina.locator('[name=telefono]').fill('0991234567');await pagina.getByRole('button',{name:'Guardar paciente'}).click();await esperar(pagina.getByText('0991234567',{exact:true})).toBeVisible();
 await pagina.setViewportSize({width:1440,height:1000});await pagina.screenshot({path:'test-results/pacientes-escritorio.png',fullPage:true});
 await pagina.getByRole('button',{name:'Desactivar',exact:true}).click();await pagina.getByRole('button',{name:'Confirmar cambio'}).click();await esperar(pagina.getByText('Inactivo',{exact:true})).toBeVisible();
 await pagina.setViewportSize({width:390,height:844});await pagina.screenshot({path:'test-results/pacientes-movil.png',fullPage:true});
 esperar(await pagina.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await pagina.getByRole('button',{name:'Cerrar sesión'}).click();await esperar(pagina.getByRole('heading',{name:'Inicia sesión'})).toBeVisible();
 await pagina.setViewportSize({width:1440,height:1000});await pagina.screenshot({path:'test-results/login.png',fullPage:true});
 await pagina.locator('[name=nombreUsuario]').fill('administrador');await pagina.locator('[name=contrasena]').fill('incorrecta');await pagina.getByRole('button',{name:'Entrar a SGLC'}).click();await esperar(pagina.getByRole('alert')).toContainText('Usuario o contraseña incorrectos');
 await pagina.getByRole('link',{name:'Regístrate'}).click();await esperar(pagina.getByRole('heading',{name:'Crea tu cuenta'})).toBeVisible();
 await completarPersona(pagina,'TEST003','Elena');await pagina.locator('[name=nombreUsuario]').fill('elena');await pagina.locator('[name=contrasena]').fill('PasswordSeguro123');await pagina.locator('[name=confirmarContrasena]').fill('PasswordSeguro123');await pagina.getByRole('button',{name:'Crear mi cuenta',exact:false}).click();
 await esperar(pagina.getByRole('heading',{name:'Mi perfil de paciente'})).toBeVisible();await esperar(pagina.getByRole('button',{name:'Nuevo paciente'})).toHaveCount(0);await esperar(pagina.getByRole('cell',{name:'TEST003',exact:true})).toBeVisible();await esperar(pagina.getByRole('cell',{name:'TEST002',exact:true})).toHaveCount(0);
});
prueba('Formulario explica contraseña, confirmación, usuario y cédula antes de enviar',async({page: pagina})=>{
 await pagina.goto('/#/registro');await esperar(pagina.getByRole('heading',{name:'Crea tu cuenta'})).toBeVisible();
 const numero=pagina.locator('[name=numeroDocumento]');await numero.fill('1710034066');await numero.blur();await esperar(pagina.locator('#hint-documento')).toContainText('dígito verificador');
 esperar(await numero.evaluate(elemento=>elemento.checkValidity())).toBe(false);
 await numero.fill('1710034065');esperar(await numero.evaluate(elemento=>elemento.checkValidity())).toBe(true);
 await pagina.locator('[name=contrasena]').fill('Mi clave!2026ñ');await pagina.locator('[name=confirmarContrasena]').fill('Mi clave!2026');
 await esperar(pagina.locator('#hint-contrasena')).toContainText('cumple');await esperar(pagina.locator('#hint-confirmarContrasena')).toContainText('no coinciden');
 await pagina.locator('[name=confirmarContrasena]').fill('Mi clave!2026ñ');await esperar(pagina.locator('#hint-confirmarContrasena')).toHaveText('Las contraseñas coinciden.');
 await esperar(pagina.locator('#password-strength')).toHaveAttribute('data-nivel','3');
 const ojo=pagina.getByRole('button',{name:'Mostrar contraseña',exact:true}).first();await esperar(ojo.locator('svg')).toHaveCount(1);await ojo.click();await esperar(pagina.locator('[name=contrasena]')).toHaveAttribute('type','text');await esperar(pagina.getByRole('button',{name:'Ocultar contraseña',exact:true})).toHaveAttribute('aria-pressed','true');await pagina.getByRole('button',{name:'Ocultar contraseña',exact:true}).click();await esperar(pagina.locator('[name=contrasena]')).toHaveAttribute('type','password');
 esperar(await pagina.locator('[name=contrasena]').evaluate(elemento=>elemento.checkValidity())).toBe(true);
 await pagina.locator('[name=nombreUsuario]').fill('Andy Mendoza');esperar(await pagina.locator('[name=nombreUsuario]').evaluate(elemento=>elemento.validationMessage)).toContain('sin espacios');
 await pagina.screenshot({path:'test-results/registro-validaciones.png',fullPage:true});
});
prueba('Modal centrado y autollenado por cédula sin duplicar Persona ni Paciente',async({page: pagina})=>{
 await pagina.goto('/#/login');await pagina.locator('[name=nombreUsuario]').fill('administrador');await pagina.locator('[name=contrasena]').fill('PasswordSeguro123');await pagina.getByRole('button',{name:'Entrar a SGLC'}).click();await esperar(pagina.getByRole('heading',{name:'Pacientes',exact:true})).toBeVisible();
 await pagina.setViewportSize({width:1440,height:1000});await pagina.getByRole('button',{name:'Nuevo paciente'}).click();
 const modal=pagina.locator('#patient-dialog');const recuadro=await modal.boundingBox();esperar(Math.abs(recuadro.x+recuadro.width/2-720)).toBeLessThan(2);esperar(Math.abs(recuadro.y+recuadro.height/2-500)).toBeLessThan(2);
 await modal.locator('[name=numeroDocumento]').fill('1710034065');await esperar(pagina.locator('#persona-lookup')).toContainText('Persona encontrada');await esperar(modal.locator('[name=nombres]')).toHaveValue('Lucía');await esperar(modal.locator('[name=correo]')).toHaveValue('lucia@example.test');await esperar(modal.locator('[name=nombres]')).toHaveAttribute('readonly','');
 await modal.locator('[name=numeroDocumento]').fill('1710034066');await esperar(modal.locator('[name=nombres]')).toHaveValue('');await modal.locator('[name=numeroDocumento]').fill('1710034065');await esperar(modal.locator('[name=nombres]')).toHaveValue('Lucía');
 await pagina.screenshot({path:'test-results/modal-persona-autocompletada.png',fullPage:true});
 await pagina.getByRole('button',{name:'Guardar paciente',exact:true}).click();await esperar(pagina.getByRole('cell',{name:'1710034065',exact:true})).toBeVisible();
 await pagina.getByRole('button',{name:'Nuevo paciente'}).click();await modal.locator('[name=numeroDocumento]').fill('1710034065');await esperar(pagina.locator('#persona-lookup')).toContainText('ya está registrada como paciente');await esperar(pagina.getByRole('button',{name:'Guardar paciente',exact:true})).toBeDisabled();
 await pagina.setViewportSize({width:390,height:844});const movil=await modal.boundingBox();esperar(Math.abs(movil.x+movil.width/2-195)).toBeLessThan(2);esperar(Math.abs(movil.y+movil.height/2-422)).toBeLessThan(2);await pagina.screenshot({path:'test-results/modal-paciente-movil.png',fullPage:true});
});
