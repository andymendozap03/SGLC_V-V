# Guía compartida del Sistema de Gestión de Laboratorio Clínico (SGLC)

**Referencia del equipo · revisada el 19 de diciembre de 2026**

Este documento reúne las decisiones del proyecto, las reglas de negocio, la organización del código y los criterios para trabajar de forma consistente. Describe lo comprobado en el código y distingue los módulos disponibles de las funcionalidades todavía pendientes.

El nombre del producto es **Sistema de Gestión de Laboratorio Clínico (SGLC)**. El nombre de un establecimiento es una configuración de su instalación; no debe quedar fijado en textos, reglas ni consultas. Los nombres técnicos existentes, como la cookie `medilab_session` y el prefijo de bases de pruebas `medilab_test`, se conservan por compatibilidad y no representan el nombre del producto.

## 1. Cómo utilizar esta guía

- Consultar esta guía antes de desarrollar un módulo o modificar una regla compartida.
- Consultar [README.md](README.md) para instalar, configurar y ejecutar el proyecto.
- Consultar los archivos de [sql/](sql/) para conocer las columnas, relaciones y rutinas exactas. Este documento no sustituye el esquema.
- Cuando cambie una regla acordada, actualizar en la misma entrega el código, las rutinas afectadas, las pruebas y este documento.
- Si el código y la guía no coinciden, verificar el comportamiento y resolver la diferencia con el equipo. No asumir que una funcionalidad está terminada porque exista su tabla o una pantalla de diseño.
- Las reglas identificadas como **pendientes** deben implementarse y probarse antes de presentarlas como disponibles.

## 2. Propósito y alcance

El SGLC organiza la información de un laboratorio clínico: personas, pacientes, médicos, catálogo de exámenes, cuentas de acceso y configuración del establecimiento. El alcance previsto también contempla solicitudes, agenda, órdenes, resultados, informes, consulta por QR, pagos y comprobantes.

Cada instalación corresponde a un establecimiento. La aplicación utiliza el primer registro de `Laboratorio` como identidad de esa instancia. **La versión actual no es una plataforma con varios establecimientos aislados dentro de la misma instalación**. No asumir que agregar otra fila de Laboratorio crea separación de usuarios o datos.

### Estado funcional

| Área | Estado comprobado |
| --- | --- |
| Registro inicial, registro público e inicio/cierre de sesión | Implementados. |
| Recuperación por correo con código de seis dígitos | Implementada; requiere SMTP configurado en cada instalación. |
| Selección de espacio Personal/Paciente | Implementada para cuentas que tienen ambos perfiles. |
| Dashboard | Implementado; consulta datos disponibles y permisos del usuario. |
| Pacientes y búsqueda de Persona por documento | Implementados, con acceso general o propio según permisos. |
| Médicos, comisión y especialidades | Implementados. |
| Categorías, exámenes, precios y parámetros | Implementados. |
| Usuarios, roles y permisos | Implementados. |
| Perfil, contraseña y fotografía | Implementados. |
| Datos y logo del establecimiento | Implementados. |
| Auditoría | Se registran operaciones en las rutinas actuales. No hay un módulo completo de consulta de auditoría. |
| Agenda, solicitudes y órdenes | Existen tablas; falta integrar su flujo completo de escritura, pantallas y reglas. |
| Registro clínico, revisión y publicación de informes | Existe el modelo y un componente de validación independiente; falta la integración completa. |
| PDF, QR, comprobantes y pagos | Están previstos en el diseño; no se consideran módulos completos disponibles. |

Que el dashboard consulte cantidades de solicitudes o informes no significa que ya exista su módulo de gestión. El componente `src/negocio/resultados.py` tampoco publica información en la base ni genera un informe por sí mismo.

## 3. Tecnologías y dependencias

| Parte | Tecnología y uso |
| --- | --- |
| Backend | Python y FastAPI. |
| Servidor de aplicación | Uvicorn. |
| Base de datos | PostgreSQL; base de referencia `bdLaboratorio`. |
| Acceso a datos | Psycopg 3 y `psycopg_pool`; consultas parametrizadas. |
| Contraseñas | bcrypt, costo 12. |
| Sesiones | PyJWT y cookie HttpOnly. |
| Variables de entorno | `python-dotenv`. |
| Imágenes | Pillow para validar, reducir y normalizar a PNG. |
| Correo | Adaptador SMTP del proyecto, con TLS. |
| Frontend | HTML, JavaScript con módulos y Tailwind CSS. |
| Iconos | Lucide, mediante recursos SVG existentes. |
| Pruebas unitarias | `unittest` y dobles de dependencias. |
| Pruebas HTTP | `unittest` con `TestClient` de FastAPI. |
| Excepciones del componente de publicación | `pytest`; ejecución independiente y reproducible en Deepnote. |
| Pruebas del navegador | Playwright. |

La referencia de ejecución es Python 3.12. PostgreSQL se verificó con la versión 19. Node.js se utiliza para herramientas del frontend y pruebas del navegador; **el backend no se ejecuta con Express**.

Las versiones reproducibles están en `requirements-lock.txt`; los rangos de compatibilidad están en `requirements.txt` y `requirements-dev.txt`. El frontend utiliza `package-lock.json` y `npm ci`. No actualizar versiones de forma aislada sin comprobar el proyecto. La generación de PDF y QR requiere concretar e integrar las dependencias previstas; no asumir que ya están instaladas.

## 4. Arquitectura y responsabilidades

Se utiliza un **monolito por capas**, desplegado como una aplicación. Las capas son **Presentación, Negocio y Datos**. La persistencia pertenece a Datos; no se agrega una cuarta capa llamada Persistencia.

```text
Navegador: HTML + JavaScript + CSS
                 |
                 v
Presentación: rutas HTTP, autenticación y respuesta
                 |
                 v
Negocio: casos de uso y validaciones
                 |
                 v
Datos: repositorios, conexiones y adaptadores
                 |
                 v
PostgreSQL: funciones de lectura y procedimientos de escritura
```

| Ubicación | Responsabilidad |
| --- | --- |
| `public/` | Interfaz, navegación, formularios y recursos públicos. |
| `styles/` | Fuentes de estilos Tailwind y componentes visuales. |
| `src/presentacion/` | Rutas, permisos HTTP, códigos de estado y delegación de solicitudes. |
| `src/negocio/` | Validaciones, servicios, selección de perfil y reglas independientes de la interfaz. |
| `src/datos/` | Repositorios PostgreSQL, conexiones, correo e imágenes. |
| `src/errores.py` | Excepción de validación compartida y errores por campo. |
| `src/app.py` | Composición de dependencias, middleware, errores y sesiones. |
| `src/server.py` | Carga del entorno y arranque del servidor. |
| `sql/` | Esquema, funciones, procedimientos e importación del catálogo. |
| `scripts/` | Instalación, migraciones, importación y utilidades de ejecución. |
| `tests/` | Pruebas separadas por propósito. |
| `var/` | Archivos locales generados, registros y resultados; fuera de Git. |

### Criterios para desarrollar

1. Los servicios de Negocio no deben depender de elementos HTML ni de objetos del navegador.
2. Los repositorios no deciden qué pantalla mostrar ni presentan mensajes visuales.
3. La interfaz no accede directamente a PostgreSQL ni recibe sus credenciales.
4. La validación del navegador ayuda al usuario; el servidor vuelve a validar y autorizar.
5. Las reglas relacionadas con integridad, permisos y concurrencia también se protegen en las rutinas de PostgreSQL cuando corresponda.
6. Las rutas actuales de imágenes delegan directamente en el adaptador `AlmacenImagenes`. Al ampliar su lógica de negocio, trasladar esa lógica a un servicio; no usar esa excepción como patrón para concentrar reglas en los controladores.
7. Evitar duplicar validadores, construir una segunda conexión paralela o crear otro sistema de sesiones para un módulo nuevo.

## 5. Conexión y operaciones de base de datos

`src/server.py` carga `.env` antes de crear `GrupoConexiones`. Psycopg utiliza `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` y `PGPASSWORD`. No se escriben contraseñas en archivos Python o SQL.

El grupo administra hasta diez conexiones. La espera por una conexión y el establecimiento tienen un límite de cinco segundos; las sentencias tienen un límite de diez segundos. El método `consultar` ejecuta con parámetros y devuelve filas como diccionarios.

```python
# Ejemplo del patrón existente: el valor se envía separado del SQL.
conexiones.consultar(
    'SELECT public.fn_usuario_login(%s) AS usuario',
    [nombre]
)
```

**Decisión común:** las lecturas utilizan funciones `fn_*`; las inserciones, actualizaciones y eliminaciones utilizan procedimientos `sp_*`, llamados mediante `CALL`. Las escrituras de relaciones, como UsuarioRol, también se realizan dentro de procedimientos. No introducir escrituras en funciones usadas para consultar ni construir SQL concatenando valores recibidos.

Una operación con varias escrituras debe ser atómica. El contexto de conexión confirma al finalizar correctamente y revierte ante una excepción. Evitar confirmar cada sentencia de una misma operación por separado. Conservar los bloqueos transaccionales existentes que protegen al primer administrador, documentos o administradores activos.

### Archivos SQL y actualización

| Archivo | Uso |
| --- | --- |
| `01_esquema_referencia.sql` | Crear las tablas en una base nueva y vacía. |
| `02_procedimientos.sql` | Seguridad inicial, acceso, validaciones y pacientes. |
| `03_gestion.sql` | Médicos, exámenes, cuentas, roles, perfil, recuperación y laboratorio. |
| `04_perfiles.sql` | Permisos según perfil, autoservicio y dashboard. |
| `05_catalogo_examenes.sql` | Importación del catálogo anterior mediante procedimiento. |
| `06_imagenes.sql` | Columnas binarias y rutinas de fotos y logos. |
| `07_referencias.sql` | Referencias por parámetro, selección y copia histórica. |
| `08_listados.sql` | Paginación SQL e índices de búsqueda. |
| `09_carga_pacientes.sql` y `10_carga_referencias.sql` | Procedimientos opcionales de carga, utilizados por sus scripts. |

`python -m scripts.instalar_bd` instala 02, 03, 04, 06, 07 y 08. El catálogo 05 se importa por separado. Mantener el orden porque los archivos posteriores pueden reemplazar funciones definidas antes.

En una base existente, no volver a ejecutar 01 para actualizarla. Crear migraciones numeradas y conservar datos. Si se agrega una columna, actualizar tanto el esquema de instalación nueva como la migración, el instalador y las preparaciones de pruebas afectadas. No renombrar o borrar columnas sin revisar todas sus dependencias.

## 6. Modelo de datos y convenciones

El esquema contiene 29 tablas. Su agrupación funcional es:

| Grupo | Tablas |
| --- | --- |
| Identidad y perfiles | Persona, Paciente, Medico, Usuario. |
| Especialidades | Especialidad, MedicoEspecialidad. |
| Autorización | Rol, Modulo, Accion, Permiso, UsuarioRol, RolPermiso. |
| Recuperación | RecuperacionContrasena. |
| Establecimiento | Laboratorio. |
| Catálogo | CategoriaExamen, Examen, ParametroExamen, ReferenciaParametro. |
| Proceso clínico | AgendaCupo, SolicitudExamen, DetalleSolicitud, Orden, HistorialEstado, ResultadoExamen, InformeResultado, AccesoResultadoQr. |
| Cobros | Comprobante, Pago. |
| Trazabilidad | Auditoria. |

### Nombres, claves y relaciones

- Tablas en singular y PascalCase: `Persona`, `ResultadoExamen`.
- Columnas en camelCase: `idPersona`, `numeroDocumento`, `precioPactado`.
- Todas las claves primarias son simples y autogeneradas. Cada tabla intermedia tiene su propio identificador; no utilizar una PK compuesta.
- Se permiten restricciones `UNIQUE` de varias columnas para impedir relaciones duplicadas. Por ejemplo: UsuarioRol por usuario y rol; RolPermiso por rol y permiso; MedicoEspecialidad por médico y especialidad.
- Las relaciones del esquema físico deben tener claves foráneas. Respetar las restricciones existentes al ampliar el modelo.
- Los identificadores mixtos se escriben con comillas dobles en PostgreSQL: `public."ResultadoExamen"` y `"idPersona"`.
- Un `id` identifica internamente una fila. Un `codigo` o `numero` identifica un elemento para su uso operativo, cuando el dominio lo necesita. No agregar códigos a todas las tablas sin un propósito.

### Tipos y precisión

- Usar `VARCHAR(n)` según el límite real del campo y `TEXT` cuando corresponda a contenido amplio.
- Los atributos decimales conservan **cuatro posiciones decimales**. El total de dígitos depende del dominio: no reemplazar todos por una misma precisión.
- Los precios se muestran con **dos decimales**, sin cambiar el valor almacenado ni redondearlo al editar otro dato.
- Para importes y porcentajes usar `Decimal` en cálculos Python; no utilizar `float` como representación de cálculo monetario.
- Los estados booleanos se envían como `true`/`false` en JSON. Las cadenas `"true"` y `"false"` no sustituyen a un booleano.
- La base utiliza `DATE` y `TIMESTAMP WITHOUT TIME ZONE`. Laboratorio tiene `zonaHoraria`. Antes de ampliar agenda o vencimientos, acordar la conversión y la zona de cada fecha; no asumir que todas las marcas actuales están en UTC.
- Las imágenes se almacenan como `bytea`, equivalente de almacenamiento binario variable en PostgreSQL. No utilizar `varbinary`, que corresponde a otro motor.

## 7. Reglas de negocio implementadas

### 7.1. Persona, paciente, médico y usuario

| ID | Regla |
| --- | --- |
| RN-PER-01 | Persona contiene la identidad y los datos comunes. Paciente, Medico y Usuario representan perfiles distintos vinculados a Persona. |
| RN-PER-02 | El par `tipoDocumento` + `numeroDocumento` es único. Cada persona puede tener como máximo una fila en cada uno de esos tres perfiles. |
| RN-PER-03 | Una misma persona puede ser paciente, médico y usuario sin duplicar su identidad. Compartir Persona también significa compartir sus datos personales. |
| RN-PER-04 | Registrar un médico no crea automáticamente una cuenta de acceso. Registrar un paciente desde gestión tampoco debe confundirse con registrar una cuenta. |
| RN-PER-05 | La búsqueda de Persona por documento requiere autorización. Si ya existe, se reutiliza su identidad; no se crea otra Persona ni se sobrescribe silenciosamente con los datos de un alta nueva. |
| RN-PER-06 | Al agregar un perfil de paciente a una Persona existente, las rutinas comprueban la coincidencia de identidad. Si ya tiene paciente, se rechaza el duplicado. |
| RN-PER-07 | El autoservicio de perfil conserva tipo y número de documento. Los cambios de identidad no se realizan desde Mi perfil. |
| RN-PER-08 | La baja de pacientes, médicos y cuentas es lógica mediante `activo`; se conserva su historial. |

### 7.2. Validación de datos personales

| Campo | Criterio actual |
| --- | --- |
| Tipo de documento | `cedula`, `pasaporte` u `otro`. |
| Número de documento | Obligatorio, hasta 25 caracteres; letras, números o guion. |
| Cédula | Diez dígitos y dígito verificador. El algoritmo actual acepta provincias 01-24 y 30; para 30 exige tercer dígito 4 o 5. |
| Nombres y apellidos | Obligatorios; hasta 150 caracteres cada uno. |
| Fecha de nacimiento | Fecha real, formato `AAAA-MM-DD`, desde 1900-01-01 hasta la fecha actual. |
| Sexo | Solo `masculino` o `femenino`, conforme al alcance acordado. |
| Dirección | Opcional para Persona, hasta 250 caracteres. |
| Teléfono | Opcional, hasta 25 caracteres; si se informa, se valida su formato. |
| Correo | Opcional para Persona; si se informa, debe tener formato válido. Para recuperar contraseña debe identificar una sola cuenta activa. |

La validación de cédula es una comprobación algorítmica local, no una consulta al Registro Civil ni una verificación de identidad de la persona.

### 7.3. Registro, cuentas y contraseñas

| ID | Regla |
| --- | --- |
| RN-USR-01 | Si no existen usuarios, se dirige al registro inicial. La primera cuenta recibe el rol administrador. La decisión se protege en PostgreSQL frente a registros concurrentes. |
| RN-USR-02 | Después de la primera cuenta, el registro público crea una cuenta de paciente. El cliente no puede enviar un rol para convertirse en administrador. |
| RN-USR-03 | Gestión de Usuarios puede crear cuentas y asignar varios roles, con los permisos necesarios. El listado incluye cuentas de personal y pacientes, diferenciadas con filtros. |
| RN-USR-04 | El nombre de usuario tiene entre 3 y 50 caracteres: letras, números, punto, guion y guion bajo. Se normaliza a minúsculas y es único. |
| RN-USR-05 | Una cuenta debe tener al menos un rol activo al guardarse desde gestión. Asignar el rol paciente crea su perfil Paciente si no existe. |
| RN-USR-06 | No se puede desactivar la propia cuenta ni dejar al sistema sin un administrador activo. El rol administrador incorporado está protegido. |
| RN-USR-07 | La contraseña tiene al menos diez caracteres y como máximo 72 bytes UTF-8. No se recorta ni se modifican sus espacios. Debe coincidir exactamente con la confirmación. |
| RN-USR-08 | Mayúsculas, minúsculas, números y símbolos son recomendaciones de fortaleza; no requisitos adicionales de aceptación. No mostrar una política que contradiga al servidor. |
| RN-USR-09 | Solo se almacena el hash bcrypt. No guardar, devolver ni registrar la contraseña original, la confirmación o el hash en respuestas de gestión. |
| RN-USR-10 | Cambiar la contraseña desde Mi perfil exige la contraseña actual. Cambiar o recuperar la contraseña invalida las sesiones anteriores y los códigos pendientes. |

El límite de bytes es un detalle técnico de bcrypt. En la interfaz utilizar el mensaje comprensible de longitud permitido; no obligar al usuario a entender bytes. El indicador de seguridad debe mostrar requisitos y recomendaciones por separado.

### 7.4. Roles, permisos y espacios de trabajo

Un rol tiene muchos permisos y un usuario puede tener muchos roles. Un permiso combina **módulo, acción y alcance**. Las acciones actuales son `consultar`, `crear`, `editar` y `activar`; esta última permite activar o desactivar. Los alcances utilizados son `todos` y `propios`.

| ID | Regla |
| --- | --- |
| RN-ACC-01 | Los roles no deben resolverse con condiciones dispersas del tipo “si es administrador”. Utilizar los permisos del módulo y de la acción. |
| RN-ACC-02 | Los permisos se comprueban en el servidor en cada solicitud. Ocultar un botón no constituye autorización. |
| RN-ACC-03 | Una cuenta con roles de personal y paciente elige entre los espacios Personal y Paciente. No se elige individualmente cada rol; los del personal se combinan en ese espacio. |
| RN-ACC-04 | En Personal se suman los permisos de sus roles distintos de paciente. En Paciente se permite únicamente el acceso propio definido para ese perfil. |
| RN-ACC-05 | Elegir Paciente no conserva permisos administrativos, aunque la misma cuenta también sea administradora. |
| RN-ACC-06 | Si hay dos espacios y todavía no se elige uno, las operaciones de negocio se bloquean hasta seleccionar. |
| RN-ACC-07 | No se puede seleccionar un perfil que no pertenece a la cuenta. Cambiarlo emite otra sesión y revoca la anterior. |
| RN-ACC-08 | Un paciente no puede consultar o editar información ajena cambiando un identificador en la URL o el cuerpo. La propiedad se comprueba en el backend y en las rutinas propias. |

Los códigos de módulos actuales son `pacientes`, `medicos`, `examenes`, `usuarios`, `roles` y `laboratorio`. Al agregar un módulo, definir sus permisos y datos iniciales antes de habilitar sus rutas o enlaces.

### 7.5. Médicos

- Cada médico se vincula a Persona y puede tener varias especialidades.
- No se pueden repetir especialidades para un médico.
- Si se asignan especialidades, exactamente una debe ser principal. La implementación admite una lista vacía; no documentar una especialidad como obligatoria sin cambiar esa regla.
- La comisión es un porcentaje entre 0 y 100, con hasta cuatro decimales.
- La comisión configurada todavía no significa que exista un proceso de liquidación o pago de comisiones implementado.

### 7.6. Exámenes y parámetros

| ID | Regla |
| --- | --- |
| RN-EXA-01 | Cada examen pertenece a una categoría y tiene código único, nombre, indicaciones opcionales, precio actual y estado. |
| RN-EXA-02 | El precio admite cero y valores positivos con hasta cuatro decimales, dentro del límite del campo. No aceptar negativos, NaN o infinito. |
| RN-EXA-03 | Las categorías se pueden crear junto al selector del formulario, si se tiene permiso. |
| RN-EXA-04 | Cada parámetro tiene nombre, tipo `numerico` o `texto`, unidad opcional, referencia textual opcional, obligatoriedad, posición y estado. |
| RN-EXA-05 | Un identificador de parámetro existente solo puede modificarse dentro del examen al que pertenece. |
| RN-EXA-06 | No se pueden repetir identificadores de parámetros en la misma edición. La posición sigue el orden enviado. |
| RN-EXA-07 | Retirar un parámetro del editor lo deja inactivo; no elimina resultados anteriores. |
| RN-EXA-08 | Editar el precio actual no actualiza el precio pactado de solicitudes existentes. |

El editor admite hasta cien parámetros por envío; médicos admite hasta treinta especialidades. Los límites de tamaño del cuerpo HTTP también se aplican. Las notas de referencia anteriores siguen siendo texto. Las nuevas referencias estructuradas se evalúan por contexto; no se interpreta texto libre ni se emite un diagnóstico.

La importación actual contiene diez categorías, 127 exámenes y 161 parámetros. Los precios de demostración no son tarifas clínicas oficiales. Repetir la importación no reemplaza la configuración ni los precios existentes; un conflicto cancela la operación.

### 7.7. Laboratorio, identidad visual e imágenes

| ID | Regla |
| --- | --- |
| RN-LAB-01 | Configurar nombre, RUC, dirección, teléfono, correo, zona horaria y logo. Nombre, RUC, dirección y zona horaria son obligatorios. |
| RN-LAB-02 | El RUC se valida actualmente por formato: trece dígitos terminados en 001. No equivale a una verificación tributaria completa. |
| RN-LAB-03 | La zona horaria debe existir. El selector ofrece Ecuador continental, Galápagos y UTC. |
| RN-LAB-04 | Login, registro y recuperación conservan SGLC y su icono fijo. La identidad configurada aparece después de autenticar. |
| RN-LAB-05 | En el menú, el RUC aparece debajo del nombre. El logo dirige al dashboard. |
| RN-IMG-01 | La foto pertenece a Usuario: `Usuario.fotoPerfil`. El logo pertenece a Laboratorio: `Laboratorio.logo`. Ambos son `bytea`. |
| RN-IMG-02 | Se aceptan PNG, JPG y WebP, hasta 2 MB de entrada y 16 megapíxeles. Se decodifican y normalizan a PNG; no aceptar SVG ni confiar solo en la extensión. |
| RN-IMG-03 | La foto se reduce a un máximo de 512 por 512 y el logo a 1024 por 1024, conservando la proporción. El PNG normalizado también debe cumplir el límite de 2 MB. |
| RN-IMG-04 | Solo el propietario autenticado puede recuperar o cambiar su fotografía. Cambiar el logo exige permiso de edición de laboratorio; la lectura del logo es pública. |
| RN-IMG-05 | El guardado utiliza `sp_guardar_imagen`; la lectura, `fn_imagen`. No volver al almacenamiento de nuevas imágenes en carpetas locales. |
| RN-IMG-06 | La foto debe actualizarse simultáneamente en perfil, menú lateral, cabecera y dashboard. Utilizar `actualizarFoto` y los contenedores `data-foto-usuario`. |
| RN-IMG-07 | Las direcciones de imagen incorporan una versión derivada de su contenido para evitar mostrar una imagen anterior. El frontend no lee directamente un campo binario de una lista de usuarios. |
| RN-IMG-08 | Los listados y la configuración JSON excluyen los binarios. Las imágenes se entregan mediante sus rutas específicas con tipo `image/png`. |

La migración `scripts.migrar_imagenes` copia archivos anteriores a la base, sin sobrescribir columnas ya informadas ni borrar los originales. Para asociar fotos anteriores utiliza el idPersona del nombre del archivo y el idUsuario de la fila. No confundir esos identificadores.

### 7.8. Recuperación por correo

- Código aleatorio de seis dígitos, incluidos posibles ceros iniciales; duración de diez minutos y un solo uso.
- Un envío posterior invalida los códigos anteriores.
- Reutilizar RecuperacionContrasena. `tokenHash` guarda HMAC-SHA-256 vinculado al usuario y al secreto, nunca el código original.
- El correo debe corresponder a una sola cuenta activa. Si varias cuentas comparten correo, deben corregir sus datos antes de utilizar la recuperación.
- La respuesta al solicitar no revela si la cuenta existe. No imprimir códigos en consola ni incluirlos en la respuesta.
- Los errores de envío SMTP se registran con un mensaje controlado, sin credenciales ni contenido del código.
- Gmail utiliza la configuración SMTP y las credenciales privadas de cada instalación. No utilizar contraseñas personales en ejemplos o documentación.

### 7.9. Referencias estructuradas y volumen

Las referencias se administran en ReferenciaParametro y se configuran desde el editor de cada parámetro. Incluyen sexo, edad por calendario, unidad, método, tipo de muestra, condiciones y vigencia; requieren una fuente. Los límites numéricos aceptan negativos, hasta cuatro decimales y extremos abiertos o cerrados. Para texto se exige referencia cualitativa sin límites numéricos. Las edades y vigencias tienen final exclusivo. Las referencias modificadas conservan una versión anterior inactiva.

Las condiciones admitidas son embarazo, ayuno y edad gestacional; sus valores tienen un esquema validado. La evaluación exige una coincidencia inequívoca. La ausencia de una referencia o de datos necesarios se comunica para revisión. Las unidades se comparan sin conversiones implícitas. El método y muestra de la referencia deben ser compatibles con la medición. El calendario de PostgreSQL ajusta aniversarios al último día del mes cuando el día original no existe en el mes de destino; las reglas neonatales que requieren mayor precisión que días quedan fuera de este alcance.

La evaluación se ofrece en `POST /api/examenes/parametros/{id}/referencia/evaluar` para usuarios con consulta de exámenes. `sp_aplicar_referencia_resultado` recupera los datos del paciente por la solicitud y conserva el contexto y la regla en `ResultadoExamen.referenciaAplicada`; no sobrescribe una referencia aplicada ni actúa sobre informes revisados o publicados. El flujo completo de resultados todavía debe llamar esta operación. Los intervalos, límites críticos y de decisión se mantienen separados.

Los listados paginan en PostgreSQL antes de generar JSON. Los selectores se reutilizan dentro del módulo; los datos clínicos de las páginas no se mantienen en una caché global. Usuarios comienza en Personal. Las flechas y el salto manual de página se bloquean cuando no corresponde navegar. El cursor de los controles deshabilitados es `not-allowed`.

La carga opcional crea pacientes, personas, cuentas y roles de paciente por lotes y conserva al personal existente. No se ejecuta al instalar la aplicación, no cambia contraseñas existentes y utiliza correos de prueba. El catálogo inicial de referencias tiene fuentes identificadas; no reemplaza referencias ni parámetros con resultados previos. Los scripts y sus instrucciones están en el README.

## 8. Reglas del proceso clínico que se deben conservar al implementarlo

Estas reglas se derivan del diseño y de sus campos históricos. **No describen un flujo completo que ya esté disponible.**

| ID | Regla o decisión para la implementación pendiente |
| --- | --- |
| RN-HIS-01 | Al crear DetalleSolicitud, copiar nombre del examen y precio vigente a `nombreExamen` y `precioPactado`. Nunca calcular un documento antiguo consultando únicamente `Examen.precioActual`. |
| RN-HIS-02 | Orden mantiene `pacienteSnapshot`: datos de identificación emitidos en ese momento. Cambiar Persona posteriormente no debe alterar silenciosamente el documento ya emitido. |
| RN-HIS-03 | ResultadoExamen conserva nombre, tipo, unidad, referencia y obligatoriedad del parámetro. Configurar el catálogo después no debe reinterpretar automáticamente resultados guardados. |
| RN-HIS-04 | Los informes tienen versión; la combinación orden/versión es única. Una corrección debe conservar la trazabilidad de la versión anterior. |
| RN-CLI-01 | Publicar un resultado exige contenido no vacío, autorización y validación previa. Los indicadores deben ser booleanos reales. El componente independiente ya comprueba estas condiciones; falta conectarlo al flujo completo. |
| RN-CLI-02 | Identificar paciente, solicitud, examen y parámetro correctos antes de registrar, revisar o publicar. Definir y probar el control transaccional de esa asociación. |
| RN-CLI-03 | Las transiciones de solicitud deben registrarse en HistorialEstado con usuario, fecha y motivo cuando corresponda. Falta acordar el catálogo completo de estados y sus transiciones permitidas. |
| RN-AGE-01 | Antes de habilitar reservas, validar inicio/fin, capacidad, disponibilidad y concurrencia. Tener AgendaCupo en el esquema no garantiza por sí solo que no se sobreasigne. |
| RN-QR-01 | El diseño guarda una huella del token QR, su vencimiento y revocación. Definir autorización y límites de consulta antes de habilitar una ruta pública de resultados. |
| RN-PAG-01 | Conservar trazabilidad de emisión/anulación de comprobantes y registro/anulación de pagos. No eliminar estos registros para corregirlos. Falta cerrar las reglas de totales, saldo, impuestos y documentos. |

No inventar nombres definitivos de estados, reglas tributarias, rangos clínicos o políticas de publicación. Acordarlos y documentarlos antes de implementarlos. Los textos de estado utilizados para contar elementos en el dashboard no son una máquina de estados completa.

## 9. Contrato de la API

La API utiliza `/api`. Las escrituras reciben JSON con `Content-Type: application/json` y un `Origin` permitido. Los binarios se reciben actualmente dentro de un campo JSON `imagen` como una dirección de datos base64 y se entregan como imagen PNG; no se utiliza multipart en estas rutas.

| Área | Rutas principales |
| --- | --- |
| Acceso | `GET /api/auth/status`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/session`, `POST /api/auth/logout`. |
| Espacios de trabajo | `GET /api/auth/perfiles`, `POST /api/auth/perfil` con `perfil: personal` o `paciente`. |
| Recuperación | `POST /api/auth/recuperacion/solicitar`, `POST /api/auth/recuperacion/confirmar`. |
| Dashboard | `GET /api/dashboard`. |
| Pacientes | `GET/POST /api/pacientes`, `GET/PUT /api/pacientes/{id}`, `PATCH /api/pacientes/{id}/estado`. |
| Persona para pacientes | `GET /api/personas/por-documento` con tipoDocumento y numeroDocumento. |
| Gestión | `GET/POST /api/{modulo}`, `PUT /api/{modulo}/{id}`, `PATCH /api/{modulo}/{id}/estado`; módulos: medicos, examenes, usuarios y roles. |
| Selectores de gestión | `GET /api/{modulo}/catalogos`; altas auxiliares de especialidades/categorías mediante `POST` en médicos/exámenes. |
| Persona para gestión | `GET /api/medicos/persona` y `GET /api/usuarios/persona`, sujetos a permisos. |
| Perfil | `GET/PUT /api/perfil`, `PUT /api/perfil/contrasena`, `GET/PUT /api/perfil/foto`. |
| Laboratorio | `GET/PUT /api/laboratorio`, `PUT /api/laboratorio/logo`. |
| Identidad pública | `GET /api/marca`, `GET /api/marca/logo`. |

Usuarios utiliza Personal como filtro inicial, tanto en la interfaz como en el valor por defecto de su servicio; el filtro explícito permite consultar los demás tipos. Los listados utilizan `q`, `page` y `estado` (`todos`, `activos`, `inactivos`); Usuarios también utiliza el filtro `tipo` (`todos`, `personal`, `pacientes`). Se muestran diez filas por página. Los identificadores deben ser enteros positivos; las páginas admitidas van de 1 a 100000.

Los nombres JSON existentes están en camelCase. No cambiarlos solo porque Python utiliza snake_case. Las respuestas de alta de distintos módulos no son todas idénticas: verificar el contrato de la ruta antes de consumirlo. En particular, el registro público devuelve `esAdministrador`; obtener la identidad mediante `/api/auth/session`.

### Errores y respuestas

| HTTP | Significado habitual |
| --- | --- |
| 200 / 201 / 202 | Consulta u operación correcta / alta / solicitud aceptada para procesamiento. |
| 400 | Validación, relaciones inválidas o formato incorrecto. |
| 401 | Falta sesión válida o credenciales incorrectas. |
| 403 | Permiso u origen no permitido. |
| 404 | Recurso inexistente o no disponible para esa consulta. |
| 409 | Duplicado o selección de perfil pendiente, según la operación. |
| 413 | Cuerpo demasiado grande. |
| 429 | Límite de intentos o solicitudes. |
| 500 / 503 | Error interno controlado / servicio temporalmente no disponible. |

Los errores de validación siguen este formato:

```json
{
  "message": "Revisa los datos del formulario.",
  "errors": [{"field": "correo", "message": "Correo inválido"}]
}
```

Usar `ErrorValidacion` y `rechazar` para datos incorrectos, y códigos SQLSTATE coherentes en PostgreSQL. No devolver trazas, consultas SQL, credenciales ni detalles internos. Los fallos inesperados deben conservar su registro técnico; no atraparlos para fingir éxito.

## 10. Sesiones, seguridad y límites actuales

- Cookie HttpOnly `medilab_session`, SameSite Strict y duración de dos horas. En producción se activa Secure y debe utilizarse HTTPS.
- No guardar el token en localStorage ni incluirlo manualmente en enlaces.
- Firma JWT HS256 con validación de emisor y destinatario. El secreto de firma incorpora un valor de arranque; reiniciar el proceso invalida las sesiones.
- Revocación y límites en memoria. La configuración actual utiliza **una instancia y un proceso**. Antes de aumentar workers o desplegar réplicas, rediseñar el estado compartido; no cambiar simplemente el número de workers.
- Cambiar roles o permisos se refleja al consultar la sesión en el servidor; no confiar en permisos guardados únicamente en el navegador.
- `APP_ORIGIN` debe coincidir con esquema y puerto de la aplicación. En desarrollo se admiten los alias locales localhost, 127.0.0.1 y ::1; las cookies de esos hosts siguen siendo independientes.
- El secreto de configuración se conserva para los códigos de recuperación pendientes. No cambiarlo sin considerar su invalidación.

| Control | Límite actual |
| --- | --- |
| API general por IP | 180 solicitudes por minuto. |
| Accesos fallidos por IP | 20 en quince minutos; un acceso correcto no consume el contador. |
| Registros públicos por IP | 20 altas en quince minutos; los rechazos no consumen el contador de altas. |
| Solicitud de código por cuenta | Tres envíos en diez minutos. |
| Solicitud de código por IP | Diez en una hora. |
| Confirmación de código por cuenta | Cinco en quince minutos. |
| Confirmación de código por IP | Veinte en quince minutos. |
| Cuerpo de rutas de foto/logo | 3 MB de JSON; además se aplican los límites propios de la imagen. |
| Cuerpo de rutas de autenticación | 24 KB. |
| Otras escrituras | 128 KB. |

No reducir estos límites para compensar validaciones incorrectas. Un formulario inválido debe mostrar el error preciso; el bloqueo tiene una finalidad diferente.

## 11. Acuerdos de interfaz

- Interfaz en español, mensajes breves y comprensibles. Evitar términos técnicos innecesarios como bytes en formularios dirigidos al usuario.
- Mantener la paleta y composición del diseño: azul petróleo, turquesa, fondos claros y jerarquía visual consistente. Reutilizar los estilos existentes.
- Inicio de sesión con identidad SGLC fija, sin botón adicional de acceso del personal ni texto promocional descartado.
- Al ingresar, abrir el dashboard; si corresponde, resolver primero el selector de espacio de trabajo.
- Menú lateral agrupado y desplegable, con un solo grupo abierto. Inicio y Mi perfil no abren automáticamente Gestión.
- Las secciones principales tienen iconos y mayor jerarquía que las subsecciones. No agregar la franja lateral intensa descartada para el estado activo.
- Utilizar Lucide para iconos SVG; no dibujar iconos nuevos ni reemplazarlos por emojis.
- Estados como Activo/Inactivo con texto claro, sin cápsulas decorativas. Acompañar acciones con iconos; si se muestra solo el icono, conservar nombre accesible y explicación de la acción.
- Los campos obligatorios llevan un asterisco rojo. La obligatoriedad visual, los atributos del formulario y la validación del servidor deben coincidir.
- Contraseñas con botón de ojo, indicador compacto y requisitos en verde o rojo en tiempo real. Diferenciar recomendaciones de condiciones obligatorias.
- Formularios modales centrados. Cuando se reutiliza Persona, mostrar arriba el aviso breve **Persona encontrada**, ajustado al texto.
- Evitar tarjetas grandes sin utilidad, leyendas promocionales de pie y elementos de navegación descartados.
- No alterar precios de cuatro decimales por mostrarlos con dos; reutilizar el comportamiento del editor actual.
- Conservar escritorio y móvil, foco de teclado, etiquetas, texto alternativo y avisos de error accesibles.
- Actualizar elementos repetidos de identidad desde los componentes compartidos, no copiando bloques distintos para cada pantalla.

## 12. Convenciones de código y trabajo en equipo

### Nombres y organización

- Funciones, variables y comentarios propios en español. Python usa snake_case y clases PascalCase; JavaScript conserva camelCase.
- Mantener nombres de bibliotecas y contratos externos cuando lo exijan. Los métodos de prueba Python comienzan con `test_` para que sean descubiertos.
- No mezclar nombres de una misma regla en varios idiomas ni renombrar campos JSON sin actualizar sus consumidores.
- Usar UTF-8, respetar `.gitattributes` y evitar cambios masivos de saltos de línea o formato ajenos al trabajo.
- Reutilizar `validacion.py`, `validacion_gestion.py`, componentes de interfaz y repositorios existentes antes de crear otro equivalente.
- Los comentarios explican decisiones o restricciones. No incluir referencias a tareas académicas, semanas, ejemplos de clase o conversaciones en el código de producto.

### Integración con Git

Repositorio: [andymendozap03/SGLC_V-V](https://github.com/andymendozap03/SGLC_V-V).

Como procedimiento de colaboración, trabajar en una rama por cambio y revisar antes de integrar a `main`. Cada integrante debe utilizar su nombre y un correo asociado a su cuenta de GitHub; que otro integrante suba un archivo no cambia automáticamente su autoría.

Antes de comenzar, actualizar la rama y revisar `git status`. Antes de subir, revisar el diff y los archivos preparados. Los commits describen el cambio, por ejemplo: `Validar disponibilidad de cupos` o `Corregir permisos de pacientes`. No incluir referencias a semanas o deberes.

No versionar `.env`, `.env.test`, contraseñas, códigos SMTP, bases con datos reales, fotos personales, `.venv`, `node_modules`, registros, resultados generados ni capturas privadas. `.env.example` contiene únicamente nombres de variables y valores ficticios. Las copias locales de imágenes anteriores permanecen fuera de Git.

No subir informes académicos o evidencias al repositorio del producto sin un acuerdo específico. No generar aportes ficticios ni atribuir commits a personas que no realizaron ese trabajo.

## 13. Instalación y ejecución comunes

Ejecutar los comandos desde la raíz del proyecto, usando una instalación propia de Python en cada equipo:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-lock.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Configurar localmente PostgreSQL, JWT y, si se usará recuperación, SMTP. No reemplazar un `.env` existente al actualizar el repositorio.

Para una base nueva, crear `"bdLaboratorio"`, conectarse a ella y ejecutar `sql/01_esquema_referencia.sql`. Después, tanto en instalaciones nuevas como existentes:

```powershell
.\.venv\Scripts\python.exe -m scripts.instalar_bd
.\.venv\Scripts\python.exe -B -m src.server
```

Abrir `http://localhost:3000` con la configuración de referencia. También se puede usar `iniciar.cmd`. Cambiar `PORT` exige revisar `APP_ORIGIN`. Detener el servidor con Ctrl+C y reiniciarlo después de cambiar Python o `.env`.

Para estilos y recursos:

```powershell
npm.cmd ci
npm.cmd run build:css
```

No editar exclusivamente `public/assets/app.css`, porque es la salida compilada; modificar `styles/input.css` y recompilar. Si el navegador mantiene recursos anteriores tras una actualización, recargar con Ctrl+F5. No copiar `.venv` entre equipos.

## 14. Pruebas y criterios de aceptación

### Qué prueba cada herramienta

| Tipo | Herramienta | Alcance |
| --- | --- | --- |
| Unitarias | unittest | Una regla o servicio aislado, con datos y dependencias simuladas. |
| HTTP/componentes | unittest + TestClient | Autenticación, validación y contratos de rutas. No contarlas como los mismos casos unitarios. |
| Integración | unittest + PostgreSQL temporal | Rutinas reales, transacciones, claves, permisos e imágenes. |
| Navegador | Playwright | Interacción visual, navegación y actualización de elementos. Algunas pruebas simulan la API; otras requieren la base de pruebas. |
| Excepciones | pytest | Condiciones de rechazo y respuestas del componente de publicación independiente. |

Los 60 casos originales están en `tests/casos_unitarios.json` y se ejecutan con `tests.unitarias.test_backend`. Los casos adicionales de gestión y perfiles se mantienen separados. Conservar sus códigos `TC-NOMBRE-01`, `02`, `03` y sus objetivos. No modificar el resultado esperado para ocultar un fallo sin revisar primero la regla.

```powershell
# Suite unitaria completa: casos originales y ampliaciones.
.\.venv\Scripts\python.exe -m unittest discover -s tests/unitarias -v

# Contratos HTTP.
.\.venv\Scripts\python.exe -m unittest discover -s tests/componentes -v

# Integración real: requiere .env.test con medilab_test*.
.\.venv\Scripts\python.exe -m scripts.probar_integracion

# Componente independiente de excepciones.
.\.venv\Scripts\python.exe -m pytest tests/excepciones/test_publicacion.py -v --tb=line

# Navegador: requiere las dependencias y configuración del README.
npm.cmd run test:e2e
```

Las pruebas de integración y de navegador que preparan datos solo se ejecutan contra bases cuyo nombre comienza con `medilab_test`. Pueden reiniciar datos y crear/eliminar bases temporales. Nunca configurarlas contra la base de trabajo.

La comparación de la versión inicial de publicación en `tests/excepciones/comparacion_antes.py` produce dos fallos intencionales; no confundirla con la suite corregida ni utilizarla como comando general de aceptación.

### Una entrega está terminada cuando

- Cumple la regla documentada y conserva los comportamientos relacionados.
- Valida datos y permisos del lado del servidor, incluida la propiedad del recurso.
- Si cambia datos, utiliza el procedimiento correspondiente y evita modificaciones parciales.
- Si cambia la base, incluye migración, instalación nueva y actualización de preparaciones de pruebas.
- Comprueba al menos el caso válido, el rechazo relevante y los límites que puedan afectar el resultado.
- Si cambia la interfaz, verifica sus estados de carga/error y las vistas relacionadas, además de la pantalla editada.
- Pasa las comprobaciones apropiadas al cambio y documenta cualquier limitación real.
- Actualiza esta guía o el README cuando cambie el uso, una decisión o una regla.
- El commit contiene únicamente archivos pertinentes y no incluye información privada.

## 15. Respaldos y operación

El respaldo de PostgreSQL con estructura y datos incluye fotos y logos porque ahora pertenecen a Usuario y Laboratorio. Las credenciales SMTP y de conexión pertenecen al entorno de cada instalación; no quedan configuradas por restaurar únicamente la base.

Verificar que la herramienta de respaldo sea compatible con la versión del servidor y realizar una restauración de prueba antes de considerar válido un respaldo. No ejecutar reinicios de esquema ni pruebas destructivas sobre la instalación de trabajo. Conservar los archivos de imágenes anteriores hasta comprobar que se migraron y que el respaldo nuevo se restaura correctamente.

La aplicación actual es de un solo proceso, con configuración y sesión local. Un despliegue público, escalado a varias instancias o atención de varios establecimientos requiere una decisión de arquitectura adicional y pruebas específicas.

## 16. Pendientes que deben acordarse antes de ampliarlos

1. Estados y transiciones de solicitudes, reservas, cancelaciones y resultados.
2. Control transaccional de cupos y política de reprogramación.
3. Revisión, publicación, retiro, corrección y versionado de informes.
4. Reglas clínicas de referencias, valores obligatorios y resultados críticos; no inferirlas de precios o textos del catálogo.
5. Alcance, vencimiento, revocación y privacidad del acceso por QR.
6. Cálculo de totales, impuestos, saldos, anulaciones y emisión de documentos; diferenciar comprobante interno de facturación tributaria.
7. Tratamiento histórico y liquidación de la comisión del médico si se habilita ese proceso.
8. Política definitiva de fechas y zonas horarias para el flujo completo.
9. Consulta de auditoría, retención, restauración y operación del sistema en producción.
10. Separación de establecimientos o varias instancias, si se decide superar el modelo de una instalación por laboratorio.

No convertir estos pendientes en características anunciadas hasta implementar y comprobar su recorrido completo.

## 17. Referencias técnicas oficiales

Las decisiones específicas del SGLC se verifican en su código. Estas fuentes respaldan el uso de las tecnologías y se pueden consultar al ampliarlas:

- [FastAPI: aplicaciones organizadas en varios archivos](https://fastapi.tiangolo.com/tutorial/bigger-applications/).
- [FastAPI: pruebas con TestClient](https://fastapi.tiangolo.com/tutorial/testing/).
- [Psycopg: administración de conexiones](https://www.psycopg.org/psycopg3/docs/advanced/pool.html).
- [PostgreSQL: variables de conexión](https://www.postgresql.org/docs/current/libpq-envars.html).
- [PostgreSQL: tipos de datos](https://www.postgresql.org/docs/current/datatype.html), incluidos decimal/numeric y bytea.
- [Python: unittest y unittest.mock](https://docs.python.org/3.12/library/unittest.html).
- [OWASP: recuperación de contraseña](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

Al incorporar una regla nueva, registrar su propósito, estado, archivos afectados y prueba de aceptación. La guía debe seguir siendo una referencia del proyecto real, no una lista de funcionalidades supuestas.
