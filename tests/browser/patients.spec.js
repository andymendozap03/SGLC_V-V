import { test,expect } from '@playwright/test';
import { createPool } from '../../src/db.js';
import { readFile } from 'node:fs/promises';
test.beforeAll(async()=>{
 process.loadEnvFile('.env.test');const pool=createPool();
 try {
 const db=(await pool.query('select current_database() db')).rows[0].db;
 if(!db.startsWith('medilab_test')) throw new Error('Solo base temporal de pruebas');
 await pool.query('TRUNCATE public."Persona",public."Usuario",public."Auditoria" RESTART IDENTITY CASCADE');
 await pool.query(await readFile(new URL('../../sql/02_procedimientos.sql',import.meta.url),'utf8'));
 await pool.query(`INSERT INTO public."Persona" ("tipoDocumento","numeroDocumento",nombres,apellidos,"fechaNacimiento",sexo,direccion,telefono,correo,"creadoEn",activo) VALUES ('cedula','1710034065','Lucía','Vera','2001-04-10','femenino','Quevedo','0991234567','lucia@example.test',localtimestamp,true)`);
 } finally { await pool.end(); }
});
async function fillPerson(page,doc,names='Andy') {
 await page.locator('[name=tipoDocumento]').selectOption('otro');
 await page.locator('[name=numeroDocumento]').fill(doc);await page.locator('[name=nombres]').fill(names);await page.locator('[name=apellidos]').fill('Mendoza');await page.locator('[name=fechaNacimiento]').fill('2000-05-20');await page.locator('[name=sexo]').selectOption('masculino');
}
test('Registro inicial, pacientes y visualizacion en escritorio y movil',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Configura tu laboratorio'})).toBeVisible();
 await fillPerson(page,'TEST001');await page.locator('[name=nombreUsuario]').fill('administrador');await page.locator('[name=contrasena]').fill('PasswordSeguro123');await page.locator('[name=confirmarContrasena]').fill('PasswordSeguro123');await page.getByRole('button',{name:'Crear cuenta de administrador'}).click();
 await expect(page.getByRole('heading',{name:'Pacientes',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Nuevo paciente'}).click();await fillPerson(page,'TEST002','María');await page.locator('[name=correo]').fill('maria@example.test');await page.getByRole('button',{name:'Guardar paciente'}).click();
 await expect(page.getByRole('cell',{name:'TEST002',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Editar de María Mendoza'}).click();await page.locator('[name=telefono]').fill('0991234567');await page.getByRole('button',{name:'Guardar paciente'}).click();await expect(page.getByText('0991234567',{exact:true})).toBeVisible();
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'test-results/pacientes-escritorio.png',fullPage:true});
 await page.getByRole('button',{name:'Desactivar',exact:true}).click();await page.getByRole('button',{name:'Confirmar cambio'}).click();await expect(page.getByText('Inactivo',{exact:true})).toBeVisible();
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'test-results/pacientes-movil.png',fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page.getByRole('button',{name:'Cerrar sesión'}).click();await expect(page.getByRole('heading',{name:'Inicia sesión'})).toBeVisible();
 await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'test-results/login.png',fullPage:true});
 await page.locator('[name=nombreUsuario]').fill('administrador');await page.locator('[name=contrasena]').fill('incorrecta');await page.getByRole('button',{name:'Entrar a MediLab'}).click();await expect(page.getByRole('alert')).toContainText('Usuario o contraseña incorrectos');
 await page.getByRole('link',{name:'Regístrate'}).click();await expect(page.getByRole('heading',{name:'Crea tu cuenta'})).toBeVisible();
 await fillPerson(page,'TEST003','Elena');await page.locator('[name=nombreUsuario]').fill('elena');await page.locator('[name=contrasena]').fill('PasswordSeguro123');await page.locator('[name=confirmarContrasena]').fill('PasswordSeguro123');await page.getByRole('button',{name:'Crear mi cuenta',exact:false}).click();
 await expect(page.getByRole('heading',{name:'Mi perfil de paciente'})).toBeVisible();await expect(page.getByRole('button',{name:'Nuevo paciente'})).toHaveCount(0);await expect(page.getByRole('cell',{name:'TEST003',exact:true})).toBeVisible();await expect(page.getByRole('cell',{name:'TEST002',exact:true})).toHaveCount(0);
});
test('Formulario explica contraseña, confirmación, usuario y cédula antes de enviar',async({page})=>{
 await page.goto('/#/registro');await expect(page.getByRole('heading',{name:'Crea tu cuenta'})).toBeVisible();
 const number=page.locator('[name=numeroDocumento]');await number.fill('1710034066');await number.blur();await expect(page.locator('#hint-documento')).toContainText('dígito verificador');
 expect(await number.evaluate(el=>el.checkValidity())).toBe(false);
 await number.fill('1710034065');expect(await number.evaluate(el=>el.checkValidity())).toBe(true);
 await page.locator('[name=contrasena]').fill('Mi clave!2026ñ');await page.locator('[name=confirmarContrasena]').fill('Mi clave!2026');
 await expect(page.locator('#hint-contrasena')).toContainText('cumple');await expect(page.locator('#hint-confirmarContrasena')).toContainText('no coinciden');
 await page.locator('[name=confirmarContrasena]').fill('Mi clave!2026ñ');await expect(page.locator('#hint-confirmarContrasena')).toHaveText('Las contraseñas coinciden.');
 await expect(page.locator('#password-strength')).toHaveAttribute('data-level','3');
 const eye=page.getByRole('button',{name:'Mostrar contraseña',exact:true}).first();await expect(eye.locator('svg')).toHaveCount(1);await eye.click();await expect(page.locator('[name=contrasena]')).toHaveAttribute('type','text');await expect(page.getByRole('button',{name:'Ocultar contraseña',exact:true})).toHaveAttribute('aria-pressed','true');await page.getByRole('button',{name:'Ocultar contraseña',exact:true}).click();await expect(page.locator('[name=contrasena]')).toHaveAttribute('type','password');
 expect(await page.locator('[name=contrasena]').evaluate(el=>el.checkValidity())).toBe(true);
 await page.locator('[name=nombreUsuario]').fill('Andy Mendoza');expect(await page.locator('[name=nombreUsuario]').evaluate(el=>el.validationMessage)).toContain('sin espacios');
 await page.screenshot({path:'test-results/registro-validaciones.png',fullPage:true});
});
test('Modal centrado y autollenado por cédula sin duplicar Persona ni Paciente',async({page})=>{
 await page.goto('/#/login');await page.locator('[name=nombreUsuario]').fill('administrador');await page.locator('[name=contrasena]').fill('PasswordSeguro123');await page.getByRole('button',{name:'Entrar a MediLab'}).click();await expect(page.getByRole('heading',{name:'Pacientes',exact:true})).toBeVisible();
 await page.setViewportSize({width:1440,height:1000});await page.getByRole('button',{name:'Nuevo paciente'}).click();
 const modal=page.locator('#patient-dialog');const box=await modal.boundingBox();expect(Math.abs(box.x+box.width/2-720)).toBeLessThan(2);expect(Math.abs(box.y+box.height/2-500)).toBeLessThan(2);
 await modal.locator('[name=numeroDocumento]').fill('1710034065');await expect(page.locator('#persona-lookup')).toContainText('Persona encontrada');await expect(modal.locator('[name=nombres]')).toHaveValue('Lucía');await expect(modal.locator('[name=correo]')).toHaveValue('lucia@example.test');await expect(modal.locator('[name=nombres]')).toHaveAttribute('readonly','');
 await modal.locator('[name=numeroDocumento]').fill('1710034066');await expect(modal.locator('[name=nombres]')).toHaveValue('');await modal.locator('[name=numeroDocumento]').fill('1710034065');await expect(modal.locator('[name=nombres]')).toHaveValue('Lucía');
 await page.screenshot({path:'test-results/modal-persona-autocompletada.png',fullPage:true});
 await page.getByRole('button',{name:'Guardar paciente',exact:true}).click();await expect(page.getByRole('cell',{name:'1710034065',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Nuevo paciente'}).click();await modal.locator('[name=numeroDocumento]').fill('1710034065');await expect(page.locator('#persona-lookup')).toContainText('ya está registrada como paciente');await expect(page.getByRole('button',{name:'Guardar paciente',exact:true})).toBeDisabled();
 await page.setViewportSize({width:390,height:844});const mobile=await modal.boundingBox();expect(Math.abs(mobile.x+mobile.width/2-195)).toBeLessThan(2);expect(Math.abs(mobile.y+mobile.height/2-422)).toBeLessThan(2);await page.screenshot({path:'test-results/modal-paciente-movil.png',fullPage:true});
});
