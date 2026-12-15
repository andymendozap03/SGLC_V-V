# Sistema de Gestión de Laboratorio Clínico (SGLC)

Aplicación web con backend **Python + FastAPI**, PostgreSQL y procedimientos almacenados. Incluye registro, inicio/cierre de sesión, recuperación por código, perfiles con foto, pacientes, médicos, exámenes, cuentas de acceso, roles, permisos e identidad del laboratorio. El frontend conserva JavaScript y Tailwind CSS.

## Requisitos

- Python 3.12 o superior; migración verificada con Python 3.12.
- PostgreSQL: se verificó con la versión 19.
- Node.js 22 o superior, solo para compilar CSS y ejecutar las pruebas del navegador.

## Instalación en Windows

Desde PowerShell, abre la carpeta del proyecto:

```powershell
cd "C:\Users\Andy Mendoza\Videos\SGLC_V-V"
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-lock.txt
```

Instala Python en Windows con `py install 3.12` si aún no está disponible. El entorno debe crearse con una instalación propia de Python. Si el ejecutable base se mueve o desaparece, hay que reconstruir `.venv`; no se debe copiar desde otro equipo ni crearlo con un runtime interno de otra aplicación.

`requirements-lock.txt` contiene las versiones verificadas de ejecución y de las herramientas HTTP de pruebas. Para resolver versiones compatibles nuevas, se pueden usar `requirements.txt` (ejecución) y `requirements-dev.txt` (desarrollo).

Si ya existe `.venv`, no necesitas crearlo de nuevo. Los comandos con la ruta completa del entorno funcionan sin activar PowerShell ni cambiar su política de ejecución.

## Configuración

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Configura los valores de tu equipo:

```dotenv
APP_ENV=development
HOST=127.0.0.1
PORT=3000
APP_ORIGIN=http://localhost:3000
PGHOST=localhost
PGPORT=5432
PGDATABASE=bdLaboratorio
PGUSER=postgres
PGPASSWORD=TU_CONTRASENA_DE_POSTGRESQL
JWT_SECRET=TU_SECRETO_ALEATORIO_DE_AL_MENOS_32_CARACTERES
```

Genera un secreto con:

```powershell
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(32))"
```

El `.env` existente sigue siendo válido: se conservan las variables `PG*`, `JWT_SECRET`, `PORT`, `HOST` y `APP_ORIGIN`. `NODE_ENV=production` también se admite por compatibilidad; se recomienda `APP_ENV=production`. No subas contraseñas, `.env`, `.env.test` ni `.venv` al repositorio.

## Base de datos

La migración reutiliza las tablas y procedimientos existentes. Si `bdLaboratorio` ya está instalada, **no recrees el esquema**: no hay que migrar usuarios, pacientes ni contraseñas.

Solo para una instalación nueva, en pgAdmin conectado a `postgres` ejecuta:

```sql
CREATE DATABASE "bdLaboratorio";
```

Después, conectado a la nueva base vacía, ejecuta `sql/01_esquema_referencia.sql`. Para instalar o actualizar las rutinas:

```powershell
.\.venv\Scripts\python.exe -m scripts.instalar_bd
```

Este comando instala `sql/02_procedimientos.sql`, `sql/03_gestion.sql`, `sql/04_perfiles.sql` y `sql/06_imagenes.sql`; no crea la base ni las tablas y no borra registros.

Las consultas de la aplicación usan funciones `fn_*`. Las altas, modificaciones y eliminaciones de relaciones usan procedimientos `sp_*` mediante `CALL`, incluidos perfiles, permisos, contraseñas y pacientes. La baja de pacientes, médicos, exámenes y cuentas conserva el registro mediante su estado activo.

Para cargar el catálogo anterior de exámenes, después de instalar las rutinas:

```powershell
.\.venv\Scripts\python.exe -m scripts.importar_examenes
```

También puedes ejecutar `sql/05_catalogo_examenes.sql` desde pgAdmin, conectado a `bdLaboratorio`. Contiene 10 categorías, 127 exámenes y 161 parámetros. Genera códigos `EX-` con el identificador original de cada examen, y asigna los identificadores de la base actual. Los 120 precios originalmente en cero se inicializan en 5.0000 para demostración; los siete precios originales se conservan. Las ejecuciones posteriores no duplican el catálogo ni reemplazan precios o configuración existentes. Un código en conflicto cancela toda la carga.

Se conservan nombres y unidades del catálogo anterior. Como no incluía tipos de resultado ni referencias, los parámetros comienzan como texto y sin rangos; pueden configurarse desde **Exámenes y precios**. La importación no incluye personas, usuarios, solicitudes ni resultados del archivo anterior. Los precios se muestran con dos decimales, pero se conservan cuatro en la base; editar otro campo no redondea el precio guardado.


## Ejecutar el proyecto

```powershell
.\.venv\Scripts\python.exe -B -m src.server
```

Abre **http://localhost:3000**. También puedes ejecutar `iniciar.cmd`. Para detenerlo, presiona `Ctrl+C`.

Los iconos SVG proceden de [Lucide](https://lucide.dev/guide/static), con su licencia en `public/assets/lucide-LICENSE`. `npm.cmd run build:icons` regenera únicamente los iconos utilizados.

El frontend compilado ya está incluido en `public/assets/app.css`. Si modificas los estilos:

```powershell
npm.cmd ci
npm.cmd run build:css
```

Cuando no existen usuarios, aparece el registro inicial. El primer usuario es administrador y los siguientes se registran como pacientes. No existen cuentas predeterminadas.

## Inicio y perfiles

Al iniciar sesión se abre el dashboard. Si una cuenta tiene roles de personal y de paciente, primero aparece un diálogo para elegir **Personal** o **Paciente**. La elección se conserva en la sesión y se puede cambiar desde el menú. Cada petición comprueba el perfil activo y sus permisos en el servidor; el perfil Paciente no permite consultar ni editar fichas ajenas. Las cuentas con un solo perfil ingresan directamente a su dashboard.

El dashboard de personal muestra cantidades reales de los módulos autorizados. El de pacientes muestra sus solicitudes e informes. La actividad reciente corresponde al usuario autenticado. El acceso, registro y recuperación muestran SGLC y su icono fijo, incluso si falla la conexión con la base. El nombre y logo configurados se aplican después de autenticar la cuenta, en el menú y el título del navegador; el RUC aparece debajo del nombre del laboratorio en el menú.

## Módulos y permisos

- **Gestión:** pacientes y médicos. Los médicos se vinculan a Persona, pueden tener varias especialidades, una principal y una comisión porcentual con cuatro decimales. Una ficha de médico no crea automáticamente una cuenta de acceso.
- **Exámenes:** categorías, indicaciones, precio actual y parámetros numéricos o de texto. El editor separa datos generales y parámetros en pestañas; permite crear una categoría junto al selector y editar numerosos parámetros en una tabla con desplazamiento. Los precios se guardan con cuatro decimales. Actualizar `Examen.precioActual` conserva `DetalleSolicitud.precioPactado`; retirar un parámetro lo deja inactivo y conserva sus resultados anteriores.
- **Usuarios:** todas las cuentas, con filtros de personal y pacientes. Un usuario puede tener varios roles; se considera personal cuando tiene algún rol distinto de Paciente. Crear una cuenta para una persona existente reutiliza su identificación. La contraseña inicial se guarda exclusivamente como hash bcrypt.
- **Roles y permisos:** asignación por módulo, acción y alcance. Los permisos de los roles del personal se suman dentro de ese perfil y se consultan en cada petición. El perfil Paciente limita el acceso a la propia persona, aunque esa cuenta también tenga roles administrativos. El menú refleja los permisos, y el servidor vuelve a comprobarlos. El administrador incorporado está protegido; los roles adicionales son configurables. Se impide desactivar la propia cuenta o dejar al sistema sin un administrador activo.
- **Mi perfil:** datos personales, foto y cambio de contraseña para cualquier cuenta autenticada. El autoservicio conserva el documento de identidad. Las fotos se consultan únicamente dentro de la sesión de su propietario.
- **Laboratorio:** nombre, RUC, dirección, teléfono, correo, zona horaria y logo. Los cambios requieren permisos del módulo Laboratorio. La instalación utiliza el primer registro de Laboratorio como identidad de la instancia; cada laboratorio instala y configura su propia instancia.

La base mantiene sus **28 tablas**. Las imágenes se normalizan a PNG y se guardan como binarios `bytea` en `Usuario.fotoPerfil` y `Laboratorio.logo`. Admite PNG, JPG y WebP de hasta 2 MB y 16 megapíxeles; las fotos se reducen a 512 px y el logo a 1024 px. Las escrituras utilizan `sp_guardar_imagen` y las lecturas `fn_imagen`. Las fotos solo se entregan al usuario autenticado; el logo es público. El respaldo de PostgreSQL incluye ambas imágenes. Para trasladar las imágenes locales existentes, ejecuta una vez `.\.venv\Scripts\python.exe -m scripts.migrar_imagenes`; conserva los archivos originales hasta verificar el respaldo.

## Recuperación por correo

Completa estas variables en `.env` con los datos de tu proveedor y reinicia el servidor:

```dotenv
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURITY=starttls
SMTP_FROM=
SMTP_USER=
SMTP_PASSWORD=
```

`SMTP_SECURITY` admite `starttls` (normalmente puerto 587) o `ssl` (normalmente 465), con validación del certificado TLS. Hasta configurar `SMTP_HOST` y `SMTP_FROM`, el formulario informa que el servicio de correo no está disponible. No se muestran códigos en pantalla ni en registros.

El usuario solicita un código de seis dígitos desde **Olvidé mi contraseña** y lo introduce con la nueva contraseña. El código vence a los diez minutos, solo se usa una vez y el siguiente envío invalida los anteriores. Se reutiliza `RecuperacionContrasena`: `tokenHash` guarda una huella HMAC-SHA-256 con el secreto del servidor y el usuario, nunca el código. Hay límites por IP y cuenta: tres envíos en diez minutos, diez envíos por IP en una hora, cinco confirmaciones por cuenta y veinte por IP en quince minutos. Para evitar seleccionar una cuenta incorrecta, la recuperación por correo requiere que ese correo corresponda a una sola cuenta activa; las cuentas que comparten correo deben actualizarlo desde su perfil.

La recuperación sigue los criterios de caducidad, uso único y control de intentos de [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html). La respuesta de solicitud no revela si el correo está registrado. Cambiar o recuperar la contraseña invalida las sesiones anteriores y los códigos pendientes. Las contraseñas necesitan al menos diez caracteres y como máximo 72 bytes UTF-8. El indicador muestra esas reglas y la confirmación en tiempo real; combinar minúsculas, mayúsculas, números y símbolos es una recomendación de seguridad, no un requisito adicional.

## Arquitectura

Se utiliza un **monolito por capas**, desplegado como una sola aplicación FastAPI:

```text
public/                    Vistas HTML, JavaScript y recursos estáticos
styles/                    Estilos Tailwind y componentes visuales
src/presentacion/          Controladores HTTP de acceso, pacientes y gestión
src/negocio/               Servicios, validaciones y reglas del sistema
src/datos/                 Repositorios PostgreSQL, conexiones, SMTP e imágenes
src/app.py                 Composición, middleware y sesiones
src/server.py              Inicio del servidor
sql/                       Esquema y rutinas transaccionales
tests/                     Pruebas separadas por tipo
var/                       Imágenes de usuarios y resultados generados (sin versionar)
```

La aplicación se organiza en tres capas: **Presentación**, **Negocio** y **Datos**. La persistencia forma parte de Datos y no constituye una cuarta capa. Las rutas de Presentación delegan en los servicios de Negocio, que validan las reglas y utilizan los repositorios de Datos. Estos consultan funciones de PostgreSQL y ejecutan procedimientos para insertar, actualizar o eliminar relaciones dentro de una transacción. Esta estructura permite ampliar el sistema sin desplegar servicios separados. Las rutas se organizan siguiendo las [herramientas de modularización de FastAPI](https://fastapi.tiangolo.com/tutorial/bigger-applications/).

El sistema mantiene cookies HttpOnly, SameSite estricto, sesiones de dos horas, validación de origen y límites de intentos. Utiliza **una instancia y un proceso**: los límites y la revocación se guardan en memoria; reiniciar invalida las sesiones. En producción utiliza HTTPS, `APP_ENV=production` y un secreto persistente para conservar la validez de los códigos pendientes.

## Pruebas unitarias con unittest

Se mantienen **60 casos, 20 unidades y 3 casos por unidad**, con los mismos códigos `TC-NOMBRE-01`, `02` y `03` de la versión anterior. Se ejecutan directamente sobre Python, sin servidor HTTP, PostgreSQL ni `.env`:

```powershell
.\.venv\Scripts\python.exe -m unittest tests.unitarias.test_backend -v
```

Una prueba individual:

```powershell
.\.venv\Scripts\python.exe -m unittest tests.unitarias.test_backend.PruebasBackend.test_TC_CEDULA_01 -v
```

Los casos se definen en `tests/casos_unitarios.json`. Las únicas adaptaciones de los resultados esperados son los nombres de las excepciones propias de Python (`ErrorValidacion` y `ValueError`). Se verifican los mismos resultados, parámetros SQL y llamadas al hash que antes.

El ejecutor guarda resultados reales y tiempos en `var/pruebas/unitarias/resultados-python.json`. Se puede elegir otro destino con la variable `SGLC_RESULTADOS`.

## Pruebas de publicación de resultados

El componente `src/negocio/resultados.py` comprueba el contenido, la autorización y la validación del resultado. Utiliza excepciones específicas y respuestas controladas. Se prueba de forma independiente de la API y de la persistencia.

Instala la dependencia y ejecuta los cinco escenarios con pytest:

```powershell
.\.venv\Scripts\python.exe -m pip install -r tests/excepciones/requirements.txt
.\.venv\Scripts\python.exe -m pytest tests/excepciones/test_publicacion.py -v --tb=line
```

Para comparar con la versión inicial:

```powershell
.\.venv\Scripts\python.exe -m pytest tests/excepciones/comparacion_antes.py -v --tb=line
```

Esta comparación produce dos fallos esperados: demuestra que la versión inicial aceptaba indicadores textuales como si fueran booleanos. Las cinco pruebas de la versión corregida deben aprobarse.

Para generar los bloques y el cuaderno reproducible de Deepnote en `var/pruebas/deepnote/`:

```powershell
.\.venv\Scripts\python.exe -m scripts.preparar_deepnote_excepciones
```

El archivo `tests/excepciones/SGLC_Excepciones.ipynb` generado se puede importar en Deepnote. Tanto el cuaderno como el JSON de bloques se regeneran desde las fuentes del proyecto.

## Comprobaciones complementarias

Las nuevas reglas de gestión se verifican por separado sin modificar los 60 casos originales:

```powershell
.\.venv\Scripts\python.exe -m unittest tests.unitarias.test_gestion tests.unitarias.test_perfiles -v
```

Las comprobaciones HTTP usan **unittest + TestClient de FastAPI**. No forman parte de los 60 casos unitarios:

```powershell
.\.venv\Scripts\python.exe -m unittest tests.componentes.test_api -v
```

Para ejecutar las unitarias y las comprobaciones HTTP:

```powershell
.\.venv\Scripts\python.exe -m unittest tests.unitarias.test_backend tests.componentes.test_api -v
```

### Integración con PostgreSQL

Usa exclusivamente una base separada cuyo nombre comience por `medilab_test`, con el esquema de `sql/01_esquema_referencia.sql` ya creado. Configura `.env.test` con sus credenciales y, para el navegador, `PORT=3100` y `APP_ORIGIN=http://localhost:3100`.

```powershell
.\.venv\Scripts\python.exe -m scripts.probar_integracion
```

Estas pruebas **reinician los datos de la base de pruebas** y rechazan cualquier nombre que no empiece por `medilab_test`. No las configures contra una base con información que quieras conservar. Cubren el primer administrador concurrente, acceso, pacientes, auditoría, permisos, duplicados, autollenado y cierre de sesión.

### Navegador con Playwright

```powershell
npm.cmd ci
npx.cmd playwright install chromium
$env:SGLC_PYTHON = (Resolve-Path .\.venv\Scripts\python.exe).Path
npm.cmd run test:e2e
```

Playwright levanta el backend Python con `.env.test` y prepara únicamente la base de pruebas. Conserva los recorridos de registro, pacientes, validaciones, modal centrado y vistas de escritorio/móvil.

La integración de gestión crea una base temporal nueva en el servidor de pruebas y la elimina al finalizar; requiere permiso para crear bases. Verifica médicos, catálogo de exámenes, usuarios, permisos, perfil, recuperación y revocación. Las imágenes de pruebas se guardan separadas de las reales.

## Problemas de inicio

- Si falta un módulo, instala `requirements-lock.txt` con el Python de `.venv`.
- Si el secreto JWT no es válido, genera uno aleatorio de al menos 32 caracteres.
- Si aparece un 503, revisa el servicio PostgreSQL, las variables `PG*` y que las rutinas estén instaladas.
- Si el puerto 3000 está ocupado, cambia `PORT` y `APP_ORIGIN` juntos y abre la dirección correspondiente.
