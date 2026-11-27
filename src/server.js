import { crearAplicacion } from './app.js';
import { crearGrupoConexiones } from './db.js';
const conexiones = crearGrupoConexiones();
conexiones.on('error', errorCapturado => console.error('Conexión de base de datos:', errorCapturado.code));
const puerto = Number(process.env.PORT || 3000);
const aplicacion = crearAplicacion({ conexiones, secreto: process.env.JWT_SECRET, origen: process.env.APP_ORIGIN || `http://localhost:${puerto}`, produccion: process.env.NODE_ENV === 'production' });
const servidor = aplicacion.listen(puerto, process.env.HOST || '127.0.0.1', () => console.log(`SGLC disponible en http://localhost:${puerto}`));
async function detenerServidor() { servidor.close(async () => { await conexiones.end(); process.exit(0); }); }
process.on('SIGINT', detenerServidor);
process.on('SIGTERM', detenerServidor);
