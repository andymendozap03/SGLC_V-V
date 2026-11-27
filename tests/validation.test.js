import test from 'node:test';
import assert from 'node:assert/strict';
import { personaSchema, registerSchema } from '../src/validation.js';
import { cedulaError, passwordStrength } from '../public/assets/validation.js';
const person = {tipoDocumento:'cedula',numeroDocumento:'1710034065',nombres:'Ana',apellidos:'Mendoza',fechaNacimiento:'2000-02-29',sexo:'femenino',telefono:'0991234567',correo:'ana@example.test',direccion:'Quevedo'};
test('Valida fecha real, no futura, formatos y longitudes', () => {
  assert.equal(personaSchema.parse(person).nombres,'Ana');
  for(const data of [{fechaNacimiento:'2023-02-29'},{fechaNacimiento:'2099-01-01'},{correo:'incorrecto'},{telefono:'abc'},{nombres:' '},{numeroDocumento:'<script>'}]) assert.equal(personaSchema.safeParse({...person,...data}).success,false);
});
test('Cédula de Ecuador: longitud, provincia, exterior, tercer dígito y módulo 10', () => {
  for(const id of ['1710034065','3040000006','0100000009']) assert.equal(cedulaError(id),'',id);
  for(const id of ['1710034066','171003406','17100340650','abcdefghij','0000000000','2500000000','1760034065','3000000000']) assert.notEqual(cedulaError(id),'',id);
  assert.equal(personaSchema.safeParse({...person,numeroDocumento:'1710034066'}).success,false);
  assert.equal(personaSchema.safeParse({...person,tipoDocumento:'pasaporte',numeroDocumento:'AB-123'}).success,true);
});
test('Contraseña acepta símbolos, tildes y espacios y confirma exactamente el texto', () => {
  for(const password of ['Mi clave!2026ñ','!@#$%^&*()_+abc','abcdefghij',' Contraseña 2026 ']) {
    const data={...person,nombreUsuario:'andy',contrasena:password,confirmarContrasena:password};
    assert.equal(registerSchema.parse(data).contrasena,password);
  }
});
test('Medidor informa cuatro niveles sin cambiar la política de aceptación', () => {
  for (const [password,level] of [['',0],['abc',1],['abcdefghij',1],['abcDEF1234',2],['Mi clave!2026ñ',3],['Una frase larga!2026',4],['á'.repeat(40),1]]) assert.equal(passwordStrength(password).level,level,password);
  assert.equal(registerSchema.safeParse({...person,nombreUsuario:'ana',contrasena:'abcdefghij',confirmarContrasena:'abcdefghij'}).success,true);
});
test('Registro no acepta roles del navegador ni contraseñas distintas o truncadas por bcrypt', () => {
  const data={...person,nombreUsuario:'ANA',contrasena:'ContraseñaSegura123',confirmarContrasena:'ContraseñaSegura123'};
  assert.equal(registerSchema.parse(data).nombreUsuario,'ana');
  assert.equal(registerSchema.safeParse({...data,rol:'administrador'}).success,false);
  assert.equal(registerSchema.safeParse({...data,confirmarContrasena:'otro'}).success,false);
  assert.equal(registerSchema.safeParse({...data,contrasena:'á'.repeat(40),confirmarContrasena:'á'.repeat(40)}).success,false);
});
