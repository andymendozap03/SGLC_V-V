# Sistema de Gestión de Laboratorio Clínico (SGLC)

Aplicación web con backend **Python + FastAPI**, PostgreSQL y procedimientos almacenados. Incluye registro, inicio/cierre de sesión y gestión de pacientes. El frontend conserva JavaScript y Tailwind CSS.

## Requisitos

- Python 3.12 o superior; migración verificada con Python 3.12.
- PostgreSQL: se verificó con la versión 19.
- Node.js 22 o superior, solo para compilar CSS y ejecutar las pruebas del navegador.

## Instalación en Windows

Desde PowerShell, abre la carpeta del proyecto:

```powershell
cd "C:\Users\Andy Mendoza\Videos\SGLC_V-V"
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-lock.txt
```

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

Este comando instala `sql/02_procedimientos.sql`; no crea la base ni las tablas y no borra registros.

## Ejecutar el proyecto

```powershell
.\.venv\Scripts\python.exe -m src.server
```

Abre **http://localhost:3000**. También puedes ejecutar `iniciar.cmd`. Para detenerlo, presiona `Ctrl+C`.

El frontend compilado ya está incluido en `public/assets/app.css`. Si modificas los estilos:

```powershell
npm.cmd ci
npm.cmd run build:css
```

Cuando no existen usuarios, aparece el registro inicial. El primer usuario es administrador y los siguientes se registran como pacientes; la asignación inicial sigue realizándose de forma atómica en PostgreSQL. No existen cuentas predeterminadas.

Los pacientes consultan/editan sus propios datos según los permisos asignados. El administrador puede gestionar pacientes, activar/desactivar registros y reutilizar personas existentes por documento. Se conservan las contraseñas bcrypt, las cookies HttpOnly, la caducidad de dos horas, la revocación al cerrar sesión, la consulta de permisos en vivo y los límites de intentos.

El prototipo utiliza **una instancia y un proceso**; las sesiones se invalidan al reiniciar el servidor, igual que antes. Para producción, usa HTTPS y `APP_ENV=production`.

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

El ejecutor guarda resultados reales y tiempos en `evidencias/unitarias/resultados-python.json`. Se puede elegir otro destino con la variable `SGLC_RESULTADOS`. Las evidencias antiguas de Node corresponden a aquella versión, no a Python.

## Pruebas de publicación de resultados

El componente `src/resultados.py` comprueba el contenido, la autorización y la validación del resultado. Utiliza excepciones específicas y respuestas controladas. Se prueba de forma independiente de la API y de la persistencia.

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

Para generar los bloques y el cuaderno reproducible de Deepnote:

```powershell
.\.venv\Scripts\python.exe -m scripts.preparar_deepnote_excepciones
```

El archivo `tests/excepciones/SGLC_Excepciones.ipynb` generado se puede importar en Deepnote. Tanto el cuaderno como el JSON de bloques se regeneran desde las fuentes del proyecto.

## Comprobaciones complementarias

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

## Organización

```text
src/app.py             API, sesiones, cookies y permisos HTTP
src/servicios.py       Servicios de usuarios y pacientes
src/resultados.py      Validación de publicación de resultados
src/validacion.py      Validación de documentos, formularios y filtros
src/seguridad.py       Permisos, bcrypt y revocación
src/db.py              Conexiones y consultas PostgreSQL
src/server.py          Arranque con Uvicorn
scripts/               Instalación de rutinas y utilidades de pruebas
tests/unitarias/       60 pruebas con unittest
tests/excepciones/     Cinco pruebas de publicación con pytest
tests/componentes/     Comprobaciones HTTP con unittest
tests/integracion/     Pruebas opcionales contra PostgreSQL temporal
tests/browser/         Recorridos del frontend con Playwright
public/                Frontend existente
sql/                   Esquema y procedimientos existentes
```

Las fuentes del backend anterior se conservan en un respaldo externo y en el historial de Git. El backend activo se ejecuta exclusivamente con Python.

## Problemas de inicio

- Si falta un módulo, instala `requirements-lock.txt` con el Python de `.venv`.
- Si el secreto JWT no es válido, genera uno aleatorio de al menos 32 caracteres.
- Si aparece un 503, revisa el servicio PostgreSQL, las variables `PG*` y que las rutinas estén instaladas.
- Si el puerto 3000 está ocupado, cambia `PORT` y `APP_ORIGIN` juntos y abre la dirección correspondiente.
