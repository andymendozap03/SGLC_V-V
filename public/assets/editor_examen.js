import {montarReferencias} from './editor_referencias.js';
import {etiquetaCampo,escapar as e,icono} from './interfaz.js';

export function camposExamen(catalogos,puedeCrear){
 return `<div class="exam-editor full"><div class="editor-tabs" role="tablist" aria-label="Configuración del examen"><button type="button" role="tab" id="tab-datos" data-tab="datos" aria-controls="pane-datos" aria-selected="true">Datos del examen</button><button type="button" role="tab" id="tab-parametros" data-tab="parametros" aria-controls="pane-parametros" aria-selected="false">Parámetros <span id="cantidad-parametros">0</span></button></div><section id="pane-datos" data-pane="datos" role="tabpanel" aria-labelledby="tab-datos"><div class="form-grid"><label class="field">${etiquetaCampo('Código',true)}<input name="codigo" required maxlength="50" placeholder="Ej. GLU"></label><label class="field">${etiquetaCampo('Nombre del examen',true)}<input name="nombre" required maxlength="150" placeholder="Ej. Glucosa"></label><div class="field"><label for="categoria-examen">${etiquetaCampo('Categoría',true)}</label><div class="category-select"><select id="categoria-examen" name="idCategoriaExamen" required><option value="">Seleccionar</option>${catalogos.categorias.map(c=>`<option value="${c.idCategoriaExamen}">${e(c.nombre)}</option>`).join('')}</select>${puedeCrear?`<button class="btn btn-secondary icon-button" type="button" id="mostrar-categoria" title="Agregar categoría" aria-label="Agregar categoría" aria-expanded="false">${icono('Plus')}</button>`:''}</div></div><label class="field">${etiquetaCampo('Precio actual ($)',true)}<input name="precioActual" type="number" required min="0" max="9999999999.9999" step="0.0001" placeholder="0.00"></label><div id="categoria-nueva" class="inline-category full" hidden><label class="field">${etiquetaCampo('Nombre de la categoría',true)}<input name="nuevoCatalogo" maxlength="150" autocomplete="off"></label><button class="btn btn-primary" type="button" id="agregar-catalogo">Crear categoría</button><button class="btn btn-link icon-button" type="button" id="cerrar-categoria" aria-label="Cancelar categoría">${icono('Close')}</button></div><label class="field full">Indicaciones y preparación<textarea name="indicaciones" rows="3" maxlength="5000" placeholder="Preparación que debe seguir el paciente"></textarea></label></div></section><section id="pane-parametros" data-pane="parametros" role="tabpanel" aria-labelledby="tab-parametros" hidden><div class="editor-toolbar"><span>Valores que se registrarán en este examen</span><button class="btn btn-secondary" type="button" id="nuevo-parametro">${icono('Plus')} Agregar parámetro</button></div><div class="parameter-scroll"><table class="parameter-table"><thead><tr><th>${etiquetaCampo('Nombre',true)}</th><th>Tipo</th><th>Unidad</th><th>Referencia</th><th>Obligatorio</th><th>Activo</th><th></th></tr></thead><tbody id="parametros"></tbody></table><p class="empty" id="parametros-vacios">Este examen todavía no tiene parámetros.</p></div></section></div>`;
}

export function montarEditorExamen(form, iniciales, opciones={}){
 const $=s=>form.querySelector(s);
 const reglas=new WeakMap();let filaActiva=null,editorReferencias=null;
 const panel=document.createElement('section');panel.className='reference-editor';panel.hidden=true;
 $('#pane-parametros').append(panel);
 function recordar(){if(filaActiva&&editorReferencias)reglas.set(filaActiva,editorReferencias.datos());}
 function abrirReferencias(fila){
  recordar();filaActiva=fila;
  const parametro={idParametroExamen:fila.dataset.id?Number(fila.dataset.id):null,nombre:fila.querySelector('[data-p=nombre]').value,unidad:fila.querySelector('[data-p=unidad]').value};
  editorReferencias=montarReferencias(panel,parametro,reglas.get(fila)||[],opciones);
  panel.hidden=false;$('#pane-parametros>.editor-toolbar').hidden=true;$('.parameter-scroll').hidden=true;
  editorReferencias.volver.onclick=()=>{recordar();panel.hidden=true;$('#pane-parametros>.editor-toolbar').hidden=false;$('.parameter-scroll').hidden=false;fila.querySelector('[data-referencias]').textContent=`Valores (${(reglas.get(fila)||[]).length})`;filaActiva=null;editorReferencias=null;};
 }

 const entradaPrecio=form.elements.precioActual;
 let valorPrecio=entradaPrecio.value;
 const mostrarPrecio=()=>{if(valorPrecio!==''&&Number.isFinite(Number(valorPrecio)))entradaPrecio.value=Number(valorPrecio).toFixed(2);};
 entradaPrecio.addEventListener('input',()=>{valorPrecio=entradaPrecio.value;});
 entradaPrecio.addEventListener('focus',()=>{entradaPrecio.value=valorPrecio;});
 entradaPrecio.addEventListener('blur',mostrarPrecio);
 mostrarPrecio();

 function pestaña(nombre){
  form.querySelectorAll('[data-pane]').forEach(p=>p.hidden=p.dataset.pane!==nombre);
  form.querySelectorAll('[data-tab]').forEach(t=>{t.setAttribute('aria-selected',String(t.dataset.tab===nombre));t.tabIndex=t.dataset.tab===nombre?0:-1;});
 }
 form.querySelectorAll('[data-tab]').forEach(boton=>{
  boton.onclick=()=>pestaña(boton.dataset.tab);
  boton.onkeydown=evento=>{if(['ArrowLeft','ArrowRight'].includes(evento.key)){evento.preventDefault();const siguiente=boton.dataset.tab==='datos'?'parametros':'datos';pestaña(siguiente);$(`[data-tab=${siguiente}]`).focus();}};
 });
 function actualizar(){const cantidad=form.querySelectorAll('.parametro-card').length;$('#cantidad-parametros').textContent=cantidad;$('#parametros-vacios').hidden=cantidad>0;}
 function agregar(p={},enfocar=false){
  const fila=document.createElement('tr');fila.className='parametro-card';if(p.idParametroExamen)fila.dataset.id=p.idParametroExamen;
  fila.innerHTML=`<td><input data-p="nombre" required maxlength="150" aria-label="Nombre del parámetro" placeholder="Ej. Glucosa"></td><td><select data-p="tipoValor" aria-label="Tipo de valor"><option value="numerico">Numérico</option><option value="texto">Texto</option></select></td><td><input data-p="unidad" maxlength="40" aria-label="Unidad" placeholder="mg/dL"></td><td><input data-p="referenciaTexto" maxlength="300" aria-label="Nota de referencia" placeholder="Nota opcional"><button type="button" class="btn btn-link" data-referencias>Valores de referencia</button></td><td><input type="checkbox" data-p="obligatorio" aria-label="Parámetro obligatorio"></td><td><input type="checkbox" data-p="activo" aria-label="Parámetro activo"></td><td><button class="btn btn-link icon-button" type="button" data-quitar aria-label="Quitar parámetro" title="Quitar parámetro">${icono('Close')}</button></td>`;
  fila.querySelectorAll('[data-p]').forEach(c=>{if(c.type==='checkbox')c.checked=p[c.dataset.p]??true;else c.value=p[c.dataset.p]??(c.tagName==='SELECT'?'numerico':'');});
  fila.querySelector('[data-quitar]').onclick=()=>{fila.remove();actualizar();};
  reglas.set(fila,p.referencias||[]);fila.querySelector('[data-referencias]').textContent=`Valores (${(p.referencias||[]).length})`;fila.querySelector('[data-referencias]').onclick=()=>abrirReferencias(fila);
  $('#parametros').append(fila);actualizar();
  if(enfocar){pestaña('parametros');fila.querySelector('input').focus();}
 }
 $('#nuevo-parametro').onclick=()=>agregar({},true);
 iniciales.forEach(p=>agregar(p));actualizar();
 $('#mostrar-categoria')?.addEventListener('click',()=>{$('#categoria-nueva').hidden=!$('#categoria-nueva').hidden;$('#mostrar-categoria').setAttribute('aria-expanded',String(!$('#categoria-nueva').hidden));if(!$('#categoria-nueva').hidden)form.elements.nuevoCatalogo.focus();});
 $('#cerrar-categoria').onclick=()=>{$('#categoria-nueva').hidden=true;$('#mostrar-categoria')?.setAttribute('aria-expanded','false');};
 form.noValidate=true;
 return {
  precio(){return valorPrecio;},
  validar(){recordar();const invalido=[...form.querySelectorAll('input,select,textarea')].find(c=>!c.checkValidity());if(!invalido)return true;pestaña(invalido.closest('[data-pane]')?.dataset.pane||'datos');for(let padre=invalido.parentElement;padre&&padre!==form;padre=padre.parentElement)if(padre.tagName==='DETAILS')padre.open=true;invalido.reportValidity();return false;},
  datos(){recordar();return [...form.querySelectorAll('.parametro-card')].map(f=>({...(f.dataset.id?{idParametroExamen:Number(f.dataset.id)}:{}),nombre:f.querySelector('[data-p=nombre]').value,tipoValor:f.querySelector('[data-p=tipoValor]').value,unidad:f.querySelector('[data-p=unidad]').value,referenciaTexto:f.querySelector('[data-p=referenciaTexto]').value,referencias:reglas.get(f)||[],obligatorio:f.querySelector('[data-p=obligatorio]').checked,activo:f.querySelector('[data-p=activo]').checked}));}
 };
}
