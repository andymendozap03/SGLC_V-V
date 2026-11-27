import { readFile } from 'node:fs/promises';
import { createPool } from '../src/db.js';
const pool = createPool();
try {
  const { rows } = await pool.query('SELECT current_database() AS db');
  if (rows[0].db !== 'bdLaboratorio' && !rows[0].db.startsWith('medilab_test')) throw new Error('La base destino debe ser bdLaboratorio o una base de pruebas medilab_test*.');
  await pool.query(await readFile(new URL('../sql/02_procedimientos.sql', import.meta.url), 'utf8'));
  console.log('Procedimientos, funciones y permisos iniciales instalados. No se ha creado ningún usuario.');
} catch (err) { console.error('No se pudo instalar:', err.code || err.message); process.exitCode = 1; }
finally { await pool.end(); }
