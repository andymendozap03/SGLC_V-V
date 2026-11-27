# SGLC — análisis estático, semana 5

Versiones del módulo de acceso y pacientes. La inspección manual se registró antes de ESLint. No se ejecutó la aplicación para identificar ni comprobar estos hallazgos.

## Revisar los archivos

- `codigo/original/`: copia inmutable del módulo antes de las correcciones.
- `codigo/corregido/`: correcciones aplicadas en la práctica.
- `reportes/inspeccion_manual_previa.json`: registro anterior al análisis automático.
- `reportes/eslint-original.json` y `eslint-corregido.json`: resultados íntegros.
- `reportes/correcciones.diff`: diferencias entre versiones.
- `reportes/manifiesto_original.json`: hashes SHA-256 del código inicial.
- `reportes/matriz_hallazgos.json`: clasificación e interpretación.

## Reproducir

Node.js 24.22.0; ESLint 10.15.0. Ejecutar desde esta carpeta:

```powershell
npm.cmd ci
node analizar.mjs original
node analizar.mjs corregido
```

La configuración principal usa complejidad máxima 12 y no se cambia entre versiones. `medir-complejidad.mjs` es una consulta auxiliar de métricas con umbral 0; sus diagnósticos no se suman a los resultados principales.

## Resultado

Original: 0 errores y 7 advertencias. Corregido: 0 errores y 4 advertencias. `loadPatients` disminuye de complejidad 25 a 12; las funciones extraídas tienen 10 y 5. Se mantienen cuatro advertencias de complejidad pendientes. La ausencia de errores del linter no demuestra ausencia de defectos ni vulnerabilidades.

Los dos defectos potenciales identificados manualmente se corrigen mediante validación de cuerpo y clasificación de respuestas HTTP. Su comprobación en esta actividad es estática, no una prueba funcional.
