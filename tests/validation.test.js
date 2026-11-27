import prueba from 'node:test';
import comprobar from 'node:assert/strict';
import { esquemaPersona, esquemaRegistro } from '../src/validation.js';
import { errorCedula, seguridadContrasena } from '../public/assets/validation.js';
const persona = {tipoDocumento:'cedula',numeroDocumento:'1710034065',nombres:'Ana',apellidos:'Mendoza',fechaNacimiento:'2000-02-29',sexo:'femenino',telefono:'0991234567',correo:'ana@example.test',direccion:'Quevedo'};
prueba('Valida fecha real, no futura, formatos y longitudes', () => {
  comprobar.equal(esquemaPersona.parse(persona).nombres,'Ana');
  for(const datos of [{fechaNacimiento:'2023-02-29'},{fechaNacimiento:'2099-01-01'},{correo:'incorrecto'},{telefono:'abc'},{nombres:' '},{numeroDocumento:'<script>'}]) comprobar.equal(esquemaPersona.safeParse({...persona,...datos}).success,false);
});
prueba('Cédula de Ecuador: longitud, provincia, exterior, tercer dígito y módulo 10', () => {
  for(const identificador of ['1710034065','3040000006','0100000009']) comprobar.equal(errorCedula(identificador),'',identificador);
  for(const identificador of ['1710034066','171003406','17100340650','abcdefghij','0000000000','2500000000','1760034065','3000000000']) comprobar.notEqual(errorCedula(identificador),'',identificador);
  comprobar.equal(esquemaPersona.safeParse({...persona,numeroDocumento:'1710034066'}).success,false);
  comprobar.equal(esquemaPersona.safeParse({...persona,tipoDocumento:'pasaporte',numeroDocumento:'AB-123'}).success,true);
});
prueba('Contraseña acepta símbolos, tildes y espacios y confirma exactamente el texto', () => {
  for(const contrasenaIngresada of ['Mi clave!2026ñ','!@#$%^&*()_+abc','abcdefghij',' Contraseña 2026 ']) {
    const datos={...persona,nombreUsuario:'andy',contrasena:contrasenaIngresada,confirmarContrasena:contrasenaIngresada};
    comprobar.equal(esquemaRegistro.parse(datos).contrasena,contrasenaIngresada);
  }
});
prueba('Medidor informa cuatro niveles sin cambiar la política de aceptación', () => {
  for (const [contrasenaIngresada,nivel] of [['',0],['abc',1],['abcdefghij',1],['abcDEF1234',2],['Mi clave!2026ñ',3],['Una frase larga!2026',4],['á'.repeat(40),1]]) comprobar.equal(seguridadContrasena(contrasenaIngresada).nivel,nivel,contrasenaIngresada);
  comprobar.equal(esquemaRegistro.safeParse({...persona,nombreUsuario:'ana',contrasena:'abcdefghij',confirmarContrasena:'abcdefghij'}).success,true);
});
prueba('Registro no acepta roles del navegador ni contraseñas distintas o truncadas por bcrypt', () => {
  const datos={...persona,nombreUsuario:'ANA',contrasena:'ContraseñaSegura123',confirmarContrasena:'ContraseñaSegura123'};
  comprobar.equal(esquemaRegistro.parse(datos).nombreUsuario,'ana');
  comprobar.equal(esquemaRegistro.safeParse({...datos,rol:'administrador'}).success,false);
  comprobar.equal(esquemaRegistro.safeParse({...datos,confirmarContrasena:'otro'}).success,false);
  comprobar.equal(esquemaRegistro.safeParse({...datos,contrasena:'á'.repeat(40),confirmarContrasena:'á'.repeat(40)}).success,false);
});
