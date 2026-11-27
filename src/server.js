import { createApp } from './app.js';
import { createPool } from './db.js';
const pool = createPool();
pool.on('error', err => console.error('Conexión de base de datos:', err.code));
const port = Number(process.env.PORT || 3000);
const app = createApp({ pool, secret: process.env.JWT_SECRET, origin: process.env.APP_ORIGIN || `http://localhost:${port}`, production: process.env.NODE_ENV === 'production' });
const server = app.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`MediLab disponible en http://localhost:${port}`));
async function stop() { server.close(async () => { await pool.end(); process.exit(0); }); }
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
