# SGLC web

Primera entrega: acceso, registro y pacientes. HTML5, CSS3 y JavaScript con Tailwind CSS compilado localmente; servidor Node.js/Express; PostgreSQL; bcryptjs y JWT. No usa datos de pacientes simulados en la aplicación.

## Iniciar en Windows

Node.js ya está instalado en este equipo. La carpeta incluye dependencias instaladas y estilos compilados.

1. Abre `.env` en el Bloc de notas. Cambia **únicamente `PGPASSWORD`** por la contraseña de tu usuario `postgres`. Si contiene `#`, espacios u otros caracteres especiales, escribe el valor entre comillas dobles. No publiques este archivo; está excluido de Git.
2. Ejecuta `instalar-bd.cmd`. Agrega funciones, procedimientos y roles a la base existente **bdLaboratorio**. No vuelve a crear las tablas, no borra datos y no crea usuarios. También puedes ejecutar `sql/02_procedimientos.sql` en el Query Tool de pgAdmin, conectado a esa base.
3. Ejecuta `iniciar.cmd` y abre **http://localhost:3000**. Mantén abierta la ventana del servidor. Para detenerlo, usa Ctrl+C.

Si no hay usuarios, verás el registro inicial. La primera cuenta será administradora. No hay usuario ni contraseña predeterminados.

También puedes abrir PowerShell en esta carpeta:

```powershell
npm.cmd run db:install
npm.cmd start
```

En otro equipo, ejecuta antes `npm.cmd ci` y `npm.cmd run build:css`. Usa Node.js 22 o posterior y PostgreSQL 14 o posterior; esta entrega se verificó con Node.js 24 y PostgreSQL 19 en Windows.

## Comportamiento

- Primer registro: crea Persona, Usuario y su rol administrador de forma atómica. Un bloqueo transaccional evita dos administradores iniciales ante registros simultáneos.
- Registros siguientes: crean Persona, Usuario y Paciente; asignan el rol paciente. El cliente nunca puede elegir un rol privilegiado.
- Administrador: consulta, busca, pagina, registra, edita, activa y desactiva pacientes.
- Paciente: consulta y edita solamente su perfil. Los límites se aplican tanto en la API como en las funciones/procedimientos.
- Una Persona puede tener perfiles de paciente, médico y usuario. Al registrar desde el módulo un documento ya existente sin perfil de paciente, se reutiliza la Persona si sus nombres, apellidos, fecha de nacimiento y sexo coinciden exactamente. No se sobrescriben automáticamente sus contactos en ese caso; pueden editarse después.
- El registro público rechaza documentos existentes; no permite apropiarse de una Persona previamente registrada por el laboratorio. Vincular una cuenta nueva a un paciente existente requiere un futuro flujo de invitación/verificación.
- La desactivación conserva datos e historial; afecta a Paciente, sin desactivar otros perfiles de la Persona.
- El modal de pacientes está centrado y permite desplazarse dentro de él en pantallas pequeñas. Al escribir una cédula válida, busca la Persona y completa su identificación y contactos. Los datos encontrados quedan en lectura durante el alta para reutilizar la ficha sin sobrescribirla; luego pueden modificarse desde Editar. Si ya tiene perfil de paciente, informa el duplicado y no permite registrar otro.
- La búsqueda de Persona requiere sesión y permisos de crear/consultar pacientes con alcance `todos`, verificados también en PostgreSQL. No se expone en el registro público.
- Los permisos efectivos se obtienen de UsuarioRol → Rol → RolPermiso → Permiso → Modulo/Accion en cada solicitud. No se confía en permisos guardados en el navegador ni en un rol fijo dentro del JWT. La pantalla de administración de roles queda para otra entrega; ya pueden configurarse en la base.
- La instalación inicial asigna al administrador permisos de pacientes con alcance `todos`, y al paciente consultar/editar con alcance `propios`. Laboratorista y contador se preparan sin permisos sobre pacientes. Reinstalar los procedimientos no restablece permisos ya configurados.
- Auditoría transaccional de registro, edición y cambios de estado. No se escriben contraseñas ni hashes en auditoría.

## Base de datos y procedimientos

La conexión usa variables `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`. El nombre de la base conserva exactamente `bdLaboratorio` y las tablas conservan nombres como `"Persona"` e `"idPersona"`.

`sql/01_esquema_referencia.sql` es una copia del esquema generado desde el modelo lógico actualizado; **solo sirve para una base vacía de pruebas o una instalación nueva**. No lo ejecutes de nuevo sobre tu base ya creada.

`sql/02_procedimientos.sql` agrega:

| Rutina | Uso |
|---|---|
| sp_registrar_usuario | Registro y asignación segura del rol inicial |
| sp_registrar_acceso | Fecha del último login |
| sp_guardar_paciente | Alta/edición y auditoría |
| sp_cambiar_estado_paciente | Baja lógica/reactivación y auditoría |
| sp_validar_persona | Validación básica en PostgreSQL |
| fn_usuario_login / fn_usuario_sesion | Lectura de cuenta y permisos |
| fn_tiene_permiso | Autorización por módulo, acción y alcance |
| fn_buscar_pacientes / fn_obtener_paciente | Consultas limitadas por permisos |
| fn_persona_por_documento | Datos para autollenado del alta, con autorización |

Las escrituras utilizan `CALL` con parámetros; las consultas utilizan funciones almacenadas. Los cambios de Persona, Paciente, roles y auditoría se confirman o revierten juntos. Se agrega un índice único sobre el nombre de usuario en minúsculas. Si tu base ya contiene usuarios que solo se diferencian en mayúsculas, resuelve esos duplicados antes de instalar.

## Sesión y despliegue

Contraseñas con bcrypt (costo 12), JWT en cookie HttpOnly/SameSite Strict, límite de intentos, validación en servidor, consultas parametrizadas, cabeceras Helmet y comprobación de Origin en todas las escrituras. La contraseña admite símbolos, espacios y tildes: requiere 10 caracteres o más y como máximo 72 bytes, sin reglas obligatorias de combinación. El formulario muestra coincidencia y requisitos sin enviar la contraseña al servidor mientras se escribe. No recorta ni transforma la contraseña.

El icono del ojo muestra/oculta la contraseña en registro, confirmación y login. El medidor usa rojo, naranja, amarillo y verde e incluye una etiqueta textual accesible. Es una estimación local basada en longitud, variedad y patrones comunes; no consulta servicios externos ni añade restricciones a la política. Una contraseña que cumple los mínimos puede tener una estimación baja.

Login y registro tienen contadores separados: el login limita 20 accesos fallidos por IP cada 15 minutos; el registro limita 20 cuentas completadas por IP cada 15 minutos. Los errores de validación no consumen esas cuotas y los inicios de sesión exitosos no consumen la cuota de login. Sigue existiendo un límite general de 180 solicitudes por minuto.

Al elegir Cédula se verifica longitud de 10 dígitos, provincia 01–24 o serie exterior 30, tercer dígito y módulo 10, con las mismas reglas en navegador, API y PostgreSQL. Pasaporte/Otro conserva la validación alfanumérica. Es una comprobación de estructura y dígito verificador, no una consulta de identidad al Registro Civil. Referencias: [Registro Civil](https://www.registrocivil.gob.ec/preguntas-frecuentes-cedulacion/), [Gobierno Electrónico, casos de serie 30](https://gitlab.gobiernoelectronico.gob.ec/mintel/ge/rutr/gobec/-/issues/597), [INEC, módulo 10](https://www.ecuadorencifras.gob.ec/documentos/web-inec/Bibliotecas/Libros/Metod_para_transformar_registros_admin_en_registros_estad.pdf).

La sesión dura hasta dos horas; al cerrar sesión se invalida en esta instancia y al reiniciar el servidor se cierran todas las sesiones. Este funcionamiento está pensado para una única instancia local.

`APP_ORIGIN` debe coincidir con la dirección desde la que abres la aplicación; usa `http://localhost:3000`, no una dirección distinta. En despliegue público configura un proxy con HTTPS/TLS, `NODE_ENV=production`, un origen HTTPS y un usuario de PostgreSQL específico para la aplicación. Las cookies se marcan Secure en producción. No incluye certificados ni despliegue público.

## Pruebas

```powershell
npm.cmd test
npm.cmd run test:integration
npm.cmd run test:e2e
```

Las dos últimas necesitan `.env.test` con una **base aislada cuyo nombre empiece por medilab_test** y las tablas del esquema de referencia instaladas. Para navegador configura también `PORT=3100`, `APP_ORIGIN=http://localhost:3100` y un JWT_SECRET de prueba de 32 caracteres o más; instala Chromium con `npx.cmd playwright install chromium`. Los tests limpian solamente la base de pruebas; se niegan a ejecutarse contra bdLaboratorio. No se entrega `.env.test` apuntando a tu base real.

Verificaciones realizadas: 5 pruebas de validación, 1 regresión de límite de intentos, 7 de integración con PostgreSQL real y 3 recorridos de navegador. Incluyen contraseñas con símbolos/tildes/espacios, coincidencia exacta, cédula incorrecta y correcta, verificación en SQL, corrección de más de 20 formularios sin bloqueo del registro, registro inicial, alta/edición/baja de pacientes, login incorrecto, registro posterior con acceso propio y vista móvil. También comprueban los niveles del medidor, el ojo, el centrado del modal y el autollenado por cédula sin duplicar Persona ni Paciente, restringido por permisos. Capturas en `evidencias/` con datos ficticios de prueba.

Esta entrega no incluye exámenes, órdenes, resultados, recuperación por correo, gestión visual de roles ni activación de cuentas de pacientes preexistentes.

## Estructura

`src/`: API, autenticación y validaciones. `public/`: interfaz. `styles/`: Tailwind y CSS. `sql/`: esquema de referencia y rutinas. `scripts/`: instalación. `tests/`: validación, integración y Playwright.

Tecnologías tomadas de la sección 6.4 del documento académico FUNDAMENTOS DE VERIFICACIÓN Y VALIDACIÓN DE SOFTWARE, proporcionado para este proyecto.

## Práctica de análisis estático — semana 5

Los archivos iniciales, correcciones, configuración reproducible y reportes se encuentran en [semana5](semana5/README.md). El código de la raíz incorpora las correcciones del ejercicio; la instalación local se mantiene separada. El análisis de esta práctica no ejecuta la aplicación.
