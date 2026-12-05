import prueba, { after as alFinalizar } from 'node:test';
import comprobar from 'node:assert/strict';
import { performance as reloj } from 'node:perf_hooks';
import { writeFileSync as escribirArchivo, mkdirSync as crearCarpeta } from 'node:fs';
import { resolve as resolverRuta, dirname as carpeta } from 'node:path';
import { casos, unidades } from '../casos-unitarios.js';

const resultados = [];
for (const caso of casos) {
  prueba(`${caso.id} - ${caso.nombre}`, async contexto => {
    const inicio = reloj.now();
    let obtenido;
    let estado = 'APROBADO';
    let detalleError = '';
    try {
      obtenido = await caso.ejecutar();
      comprobar.deepEqual(obtenido, caso.esperado);
    } catch (error) {
      estado = 'FALLIDO';
      detalleError = error.message;
      throw error;
    } finally {
      const tiempoMs = reloj.now() - inicio;
      resultados.push({id:caso.id,unidad:caso.unidad,nombre:caso.nombre,
        entrada:caso.entrada,esperado:caso.esperado,obtenido,estado,tiempoMs,detalleError});
      if (process.env.SGLC_EVIDENCIA === '1') contexto.diagnostic(`Tiempo de la unidad: ${tiempoMs.toFixed(6)} ms`);
    }
  });
}

alFinalizar(() => {
  const destino = resolverRuta(process.env.SGLC_RESULTADOS || 'evidencias/unitarias/resultados.json');
  crearCarpeta(carpeta(destino), { recursive:true });
  escribirArchivo(destino, JSON.stringify({fecha:new Date().toISOString(),node:process.version,
    unidades,resultados},null,2));
});
