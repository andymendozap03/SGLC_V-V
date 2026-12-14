/** Copia geometrías originales de Lucide; no dibuja ni modifica los iconos. */
import {readFile,writeFile,copyFile} from 'node:fs/promises';
const nombres=['house','users','stethoscope','flask-conical','file-text','credit-card','chart-no-axes-combined','settings','log-out','shield-check','hospital','circle-user-round','eye','eye-off','square-pen','power','circle-check','plus','x','menu','chevron-down','arrow-right','arrow-left','search'];
const base=new URL('../node_modules/lucide-static/',import.meta.url);
let simbolos='';
for(const nombre of nombres){
  const original=await readFile(new URL('icons/'+nombre+'.svg',base),'utf8');
  const coincidencia=original.match(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/);
  if(!coincidencia)throw new Error('SVG no válido: '+nombre);
  const atributos=coincidencia[1].replace(/\s(?:width|height|xmlns)="[^"]*"/g,'').split(/\r?\n/).map(linea=>linea.trimEnd()).join('\n');
  const cuerpo=coincidencia[2].split(/\r?\n/).map(linea=>linea.trimEnd()).join('\n');
  simbolos+=`<symbol id="${nombre}"${atributos}>${cuerpo}</symbol>\n`;
}
await writeFile(new URL('../public/assets/lucide.svg',import.meta.url),`<svg xmlns="http://www.w3.org/2000/svg"><!-- Iconos originales de Lucide; licencia ISC adjunta. -->${simbolos}</svg>`);
await copyFile(new URL('LICENSE',base),new URL('../public/assets/lucide-LICENSE',import.meta.url));
console.log('Iconos Lucide preparados.');
