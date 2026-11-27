import { readFile as leerArchivo } from 'node:fs/promises';
import { crearGrupoConexiones } from '../src/db.js';
const conexiones = crearGrupoConexiones();
try {
  const { rows: filas } = await conexiones.query('SELECT current_database() AS db');
  if (filas[0].db !== 'bdLaboratorio' && !filas[0].db.startsWith('medilab_test')) throw new Error('La base destino debe ser bdLaboratorio o una base de pruebas medilab_test*.');
  await conexiones.query(await leerArchivo(new URL('../sql/02_procedimientos.sql', import.meta.url), 'utf8'));
  console.log('Procedimientos, funciones y permisos iniciales instalados. No se ha creado ningún usuario.');
} catch (errorCapturado) { console.error('No se pudo instalar:', errorCapturado.code || errorCapturado.message); process.exitCode = 1; }
finally { await conexiones.end(); }
