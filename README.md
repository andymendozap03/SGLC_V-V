# Sistema de Gestión de Laboratorio Clínico (SGLC)

Aplicación web parametrizable para la gestión de un laboratorio clínico. La versión actual incluye registro, inicio y cierre de sesión, permisos por roles y gestión de pacientes: búsqueda, registro, edición, activación y desactivación.

El frontend utiliza HTML, CSS, JavaScript y Tailwind CSS. El backend está desarrollado con JavaScript, Node.js y Express; utiliza PostgreSQL, funciones y procedimientos almacenados, Zod, bcryptjs y JWT.

## Requisitos

- Node.js 22 o posterior, con npm. Las pruebas unitarias se verificaron con Node.js 24.22.0.
- PostgreSQL; la base del proyecto se ha utilizado con PostgreSQL 19.
- pgAdmin o un cliente SQL para preparar la base de datos.
- Git para descargar el repositorio y, opcionalmente, Visual Studio Code.

## Instalación y ejecución en Windows

Los comandos siguientes se ejecutan en PowerShell. Se utiliza `npm.cmd` para llamar directamente al ejecutable de npm en Windows.

### 1. Descargar el proyecto

```powershell
git clone https://github.com/andymendozap03/SGLC_V-V.git
cd SGLC_V-V
npm.cmd ci
```

Si ya tienes el repositorio, abre una terminal en su carpeta. Ejecuta `npm.cmd ci` para instalar las dependencias registradas en `package-lock.json`.

### 2. Configurar el archivo `.env`

Crea el archivo local a partir del ejemplo, si todavía no existe:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Configura la conexión de PostgreSQL y el secreto de la sesión:

```dotenv
NODE_ENV=development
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

Sustituye los dos últimos valores por los de tu instalación. Puedes generar un secreto aleatorio con:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copia el resultado en `JWT_SECRET`. El servidor rechaza secretos de menos de 32 caracteres o que comiencen por `REEMPLAZAR`. Si la contraseña de PostgreSQL contiene espacios o `#`, escribe el valor entre comillas dobles en `.env`.

El archivo `.env` es privado y está excluido de Git; `.env.example` contiene únicamente valores de ejemplo.

### 3. Preparar la base de datos

**Instalación nueva:** crea la base en pgAdmin con el nombre exacto `bdLaboratorio`. También puedes ejecutar, conectado a la base `postgres`:

```sql
CREATE DATABASE "bdLaboratorio";
```

Después, conecta el Query Tool a `bdLaboratorio`, abre `sql/01_esquema_referencia.sql` y ejecútalo para crear las tablas. Este archivo se utiliza únicamente en una base vacía.

**Si la base y sus tablas ya existen:** conserva esa estructura y omite el paso anterior.

En ambos casos, instala las funciones, procedimientos y permisos iniciales desde la carpeta del proyecto:

```powershell
npm.cmd run db:install
```

Este comando utiliza la conexión del archivo `.env` y ejecuta `sql/02_procedimientos.sql`. No crea la base ni las tablas. También puedes ejecutar ese archivo SQL desde pgAdmin conectado a `bdLaboratorio`.

### 4. Preparar los estilos e iniciar el servidor

```powershell
npm.cmd run build:css
npm.cmd start
```

Abre **http://localhost:3000** y deja la terminal del servidor abierta. Para detenerlo, presiona **Ctrl+C**.

Para desarrollar con reinicio automático al modificar archivos del servidor:

```powershell
npm.cmd run dev
```

Después de la configuración inicial también puedes utilizar `instalar-bd.cmd` para instalar las rutinas e `iniciar.cmd` para iniciar el servidor.

### 5. Crear la primera cuenta

Si no existen usuarios, la aplicación muestra el registro inicial y la primera cuenta recibe el rol administrador. No hay credenciales predeterminadas. Los registros públicos posteriores reciben el rol paciente y no pueden elegir un rol privilegiado.

El administrador puede gestionar pacientes. El usuario paciente consulta y edita su propio perfil según sus permisos. El catálogo de roles y permisos está preparado en la base; la versión actual no incluye una pantalla para administrarlos.

## Ejecutar las pruebas unitarias

Estas pruebas funcionan sin iniciar Express, sin una base de datos real y sin configurar `.env`:

```powershell
npm.cmd test
```

El comando equivalente es:

```powershell
npm.cmd run test:unitarias
```

La suite contiene **60 casos sobre 20 unidades del backend**, tres por unidad. Los casos utilizan identificadores como `TC-CEDULA-01`, `TC-CLAVE-01` y `TC-GUARDAR-01`. Las dependencias de persistencia y las operaciones de hash se simulan para comprobar cada unidad de forma aislada.

Para ejecutar un caso individual:

```powershell
node --test --test-name-pattern="^TC-CEDULA-01 -" tests/unitarias/backend.test.js
```

Los escenarios y sus datos se encuentran en `tests/casos-unitarios.js`; el registro de pruebas, las aserciones y la medición de tiempo están en `tests/unitarias/backend.test.js`. La ejecución guarda los resultados en `evidencias/unitarias/resultados.json`; ese archivo se genera localmente y no se versiona.

## Otras comprobaciones del proyecto

Estas suites se conservan como comprobaciones complementarias y no forman parte del conteo de los 60 casos unitarios:

| Comando | Comprobación |
| --- | --- |
| `npm.cmd run test:componentes` | Aplicación y rutas HTTP con persistencia simulada. |
| `npm.cmd run test:regresion` | Validaciones anteriores y límite de intentos de acceso y registro. |
| `npm.cmd run test:integration` | Integración con PostgreSQL en una base de pruebas aislada. |
| `npm.cmd run test:e2e` | Recorridos de la interfaz con Playwright. |

Las pruebas de integración y navegador requieren un archivo `.env.test` y una base exclusiva cuyo nombre comience por `medilab_test`, con las tablas del esquema de referencia y las rutinas instaladas. Ese prefijo se conserva por compatibilidad con la protección de las pruebas. No deben apuntar a `bdLaboratorio`. Para el navegador se utiliza `PORT=3100`, `APP_ORIGIN=http://localhost:3100` y un secreto JWT de prueba. Instala Chromium con `npx.cmd playwright install chromium` si vas a ejecutar Playwright.

## Estructura principal

```text
src/                       Backend, servicios, seguridad y validaciones
public/                    Interfaz y recursos del navegador
styles/                    Estilos de Tailwind CSS
sql/                       Esquema y rutinas de PostgreSQL
scripts/                   Instalación de rutinas
tests/casos-unitarios.js    Escenarios de los 60 casos unitarios
tests/unitarias/           Ejecución de las pruebas unitarias
tests/componentes/         Comprobaciones HTTP complementarias
tests/browser/             Recorridos con Playwright
.env.example               Plantilla de configuración sin credenciales reales
```

## Problemas habituales al iniciar

- **No se conecta a PostgreSQL:** comprueba que el servicio esté iniciado y revisa `PGHOST`, `PGPORT`, `PGUSER` y `PGPASSWORD` en `.env`.
- **No encuentra las tablas:** conecta pgAdmin a `bdLaboratorio` y comprueba que se haya instalado el esquema.
- **No encuentra una función o procedimiento:** ejecuta `npm.cmd run db:install` después de crear las tablas.
- **Rechaza el secreto JWT:** sustituye el marcador de `.env.example` por un secreto aleatorio de al menos 32 caracteres.
- **Rechaza el origen de una solicitud:** abre la aplicación usando exactamente la dirección de `APP_ORIGIN`; por defecto, `http://localhost:3000`.

El alcance implementado actualmente es acceso, registro y pacientes. Los módulos de exámenes, órdenes, resultados, recuperación por correo y administración visual de roles quedan pendientes.
