import { camposExamen, montarEditorExamen } from './editor_examen.js';
import { etiquetaCampo, escapar as e, politicaContrasena, icono, actualizarIdentidad, actualizarFoto } from './interfaz.js';

const nombres={medicos:'Médicos',examenes:'Exámenes y precios',usuarios:'Usuarios',roles:'Roles y permisos'};
const singular={medicos:'médico',examenes:'examen',usuarios:'usuario',roles:'rol'};
const claves={medicos:'idMedico',examenes:'idExamen',usuarios:'idUsuario',roles:'idRol'};
const descripciones={medicos:'Administra los médicos remitentes, sus especialidades y comisiones.',examenes:'Configura el catálogo, los precios y los parámetros de cada examen.',usuarios:'Gestiona las cuentas de acceso del personal y de los pacientes.',roles:'Define lo que puede consultar, crear o modificar cada rol.'};
const encabezado=(titulo,descripcion,accion='')=>`<div class="page-heading"><div><h1>${titulo}</h1><p>${descripcion}</p></div>${accion}</div>`;
const campo=(nombre,etiqueta,tipo='text',atributos='')=>`<label class="field">${etiquetaCampo(etiqueta,/\brequired\b/.test(atributos))}<input name="${nombre}" type="${tipo}" ${atributos}></label>`;
const seleccion=(nombre,etiqueta,opciones)=>`<label class="field">${etiquetaCampo(etiqueta,true)}<select name="${nombre}" required><option value="">Seleccionar</option>${opciones}</select></label>`;
const opcion=(id,nombre)=>`<option value="${e(id)}">${e(nombre)}</option>`;
const estado=(activo)=>`<span class="status ${activo?'':'off'}">${activo?'Activo':'Inactivo'}</span>`;

export async function mostrarGestion(modulo, h) {
  const {raiz,api,marco,permiso,aviso,camposPersona,configurarValidacion,contrasena,ojos}=h;
  let pagina=1,items=[],catalogos={},consulta=0,catalogosCargados=false;
  raiz.innerHTML=marco(modulo,`<main class="content">${encabezado(nombres[modulo],descripciones[modulo],permiso(modulo,'crear')?`<button class="btn btn-primary" id="nuevo" disabled>${icono('Plus')} Nuevo ${singular[modulo]}</button>`:'')}<section class="panel"><div class="panel-title">${modulo==='usuarios'?'Cuentas de acceso':'Directorio'}<span class="count-badge" id="cantidad">—</span></div><form class="filters" id="buscar"><input class="search-input" name="q" placeholder="Buscar por nombre${modulo==='medicos'||modulo==='usuarios'?', apellido o documento':' o código'}" maxlength="100" aria-label="Buscar"><select name="estado" aria-label="Estado"><option value="todos">Todos los estados</option><option value="activos">Activos</option><option value="inactivos">Inactivos</option></select>${modulo==='usuarios'?'<select name="tipo" aria-label="Tipo de cuenta"><option value="todos">Todas las cuentas</option><option value="personal" selected>Personal</option><option value="pacientes">Pacientes</option></select>':''}<button class="btn btn-secondary">Buscar</button></form><div class="table-scroll"><table><thead id="cabecera"></thead><tbody id="filas"></tbody></table></div><div id="lista-error" class="error-message" hidden role="alert"></div><div id="vacio" class="empty">Cargando…</div><footer class="table-footer"><span id="rango"></span><div class="pagination"><button class="btn btn-secondary" id="anterior">←</button><label class="sr-only" for="ir-pagina-gestion">Número de página</label><input class="page-input" id="ir-pagina-gestion" aria-label="Número de página" type="number" min="1" max="1" step="1" value="1" disabled><span id="pagina"></span><button class="btn btn-secondary" id="siguiente">→</button></div></footer></section></main><dialog id="gestion-dialog"><div class="dialog-header"><h2 id="gestion-titulo"></h2><button class="btn btn-link" id="cerrar-gestion" aria-label="Cerrar">${icono('Close')}</button></div><div class="dialog-body" id="gestion-cuerpo"></div></dialog>`);
  const $=s=>raiz.querySelector(s), formulario=$('#buscar');
  const titulos={medicos:['Médico','Documento','Especialidades','Comisión','Estado','Acciones'],examenes:['Examen','Categoría','Precio','Parámetros','Estado','Acciones'],usuarios:['Usuario','Persona','Tipo de cuenta','Roles','Estado','Acciones'],roles:['Rol','Código','Permisos','Estado','Acciones']};
  $('#cabecera').innerHTML='<tr>'+titulos[modulo].map(t=>`<th>${t}</th>`).join('')+'</tr>';
  function fila(item) {
    let celdas;
    if(modulo==='medicos')celdas=[`<strong>${e(item.nombres+' '+item.apellidos)}</strong><small>${e(item.correo||'Sin correo')}</small>`,e(item.numeroDocumento),e(item.especialidades.map(s=>s.nombre+(s.principal?' · Principal':'')).join(', ')||'Sin especialidad'),Number(item.comision).toFixed(4)+' %',estado(item.activo)];
    if(modulo==='examenes')celdas=[`<strong>${e(item.nombre)}</strong><small>${e(item.codigo)}</small>`,e(item.categoria),'$ '+Number(item.precioActual).toFixed(2),String(item.parametros.filter(p=>p.activo).length),estado(item.activo)];
    if(modulo==='usuarios')celdas=[`<strong>${e(item.nombreUsuario)}</strong><small>${e(item.numeroDocumento)}</small>`,e(item.nombres+' '+item.apellidos),item.esPersonal?'Personal':'Paciente',e(item.roles.map(r=>r.nombre).join(' · ')),estado(item.activo)];
    if(modulo==='roles')celdas=[`<strong>${e(item.nombre)}</strong><small>${e(item.descripcion||'')}</small>`,e(item.codigo),String(item.permisos.length),estado(item.activo)];
    const protegido=modulo==='roles'&&item.codigo==='administrador';
    return `<tr>${celdas.map(c=>`<td>${c}</td>`).join('')}<td><div class="row-actions"><button class="btn btn-link" data-editar="${item[claves[modulo]]}">${icono(permiso(modulo,'editar')&&!protegido?'Edit':'Eye')}<span>${permiso(modulo,'editar')&&!protegido?'Editar':'Ver'}</span></button>${permiso(modulo,'activar')&&!protegido?`<button class="btn btn-link muted" data-estado="${item[claves[modulo]]}">${icono(item.activo?'Power':'Activate')}<span>${item.activo?'Desactivar':'Activar'}</span></button>`:''}</div></td></tr>`;
  }
  async function cargar() {
    const secuencia=++consulta;
    $('#lista-error').hidden=true;$('#anterior').disabled=true;$('#siguiente').disabled=true;$('#ir-pagina-gestion').disabled=true;
    try {
      const parametros=new URLSearchParams(new FormData(formulario));parametros.set('page',pagina);
      const [resultado,opciones]=await Promise.all([api('/'+modulo+'?'+parametros),catalogosCargados?Promise.resolve(catalogos):api('/'+modulo+'/catalogos')]);
      if(secuencia!==consulta||!raiz.contains(formulario))return;
      items=resultado.items;catalogos=opciones;catalogosCargados=true;if($('#nuevo'))$('#nuevo').disabled=false;
      $('#filas').innerHTML=items.map(fila).join('');$('#vacio').hidden=items.length>0;$('#vacio').textContent='No hay registros para esta búsqueda.';$('#cantidad').textContent=resultado.total;
      const paginas=Math.max(1,Math.ceil(resultado.total/10));if(pagina>paginas){pagina=paginas;return cargar();}$('#pagina').textContent=`de ${paginas}`;$('#ir-pagina-gestion').value=pagina;$('#ir-pagina-gestion').max=paginas;$('#ir-pagina-gestion').disabled=paginas===1;$('#rango').textContent=`${resultado.total} registros`;$('#anterior').disabled=pagina<=1;$('#siguiente').disabled=pagina>=paginas;
    } catch(error){if(secuencia!==consulta||!raiz.contains(formulario))return;$('#vacio').hidden=true;$('#lista-error').hidden=false;$('#lista-error').textContent=error.message;}
  }
  formulario.onsubmit=ev=>{ev.preventDefault();pagina=1;cargar();};
  formulario.querySelectorAll('select').forEach(s=>s.onchange=()=>formulario.requestSubmit());
  $('#anterior').onclick=()=>{pagina--;cargar();};$('#siguiente').onclick=()=>{pagina++;cargar();};
  const saltar=()=>{const entrada=$('#ir-pagina-gestion'),valor=Number(entrada.value);if(!Number.isInteger(valor)||valor<1||valor>Number(entrada.max)){entrada.value=pagina;return;}if(valor!==pagina){pagina=valor;cargar();}};$('#ir-pagina-gestion').onchange=saltar;$('#ir-pagina-gestion').onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();saltar();}};
  $('#cerrar-gestion').onclick=()=>$('#gestion-dialog').close();
  $('#nuevo')?.addEventListener('click',()=>abrir());
  $('#filas').onclick=ev=>{const editar=ev.target.closest('[data-editar]'),cambiar=ev.target.closest('[data-estado]');if(editar)abrir(items.find(i=>String(i[claves[modulo]])===editar.dataset.editar));if(cambiar)confirmar(items.find(i=>String(i[claves[modulo]])===cambiar.dataset.estado));};
  function errores(form,error){h.errores(form,error);}
  function camposExtra(item) {
    if(modulo==='medicos') return campo('comision','Comisión (%) *','number','required min="0" max="100" step="0.0001" value="0.0000"')+`<section class="field full"><span>Especialidades · selecciona una principal</span><div class="check-list">${catalogos.especialidades.map(s=>`<label><input type="checkbox" name="especialidad" value="${s.idEspecialidad}"> ${e(s.nombre)} <span class="principal-option"><input type="radio" name="principal" value="${s.idEspecialidad}" aria-label="Principal: ${e(s.nombre)}"> Principal</span></label>`).join('')||'<p class="muted">Crea una especialidad para asociarla al médico.</p>'}</div></section><div class="inline-add full">${campo('nuevoCatalogo','Nueva especialidad','text','maxlength="150"')}<button type="button" class="btn btn-secondary" id="agregar-catalogo">Agregar</button></div>`;
    if(modulo==='usuarios')return campo('nombreUsuario','Nombre de usuario *','text','required minlength="3" maxlength="50"')+`<section class="field full">${etiquetaCampo('Roles',true)}<div class="check-list">${catalogos.roles.filter(r=>r.activo||item?.roles.some(i=>i.idRol===r.idRol)).map(r=>`<label><input type="checkbox" name="rol" value="${r.idRol}"> ${e(r.nombre)}${r.activo?'':' (inactivo)'}</label>`).join('')}</div></section>`+(!item?contrasena('contrasena','Contraseña *')+contrasena('confirmarContrasena','Confirmar contraseña *')+politicaContrasena():'');
    if(modulo==='roles')return campo('codigo','Código *','text','required maxlength="50"')+campo('nombre','Nombre del rol *','text','required maxlength="150"')+`<label class="field full">Descripción<textarea name="descripcion" maxlength="2000" rows="2"></textarea></label><section class="field full"><span>Permisos</span><div class="permission-grid">${Object.entries(Object.groupBy(catalogos.permisos,p=>p.modulo)).map(([grupo,permisos])=>`<fieldset><legend>${e(grupo)}</legend>${permisos.map(p=>`<label><input type="checkbox" name="permiso" value="${p.idPermiso}"> ${e(p.accion)} <small>${e(p.alcance==='propios'?'Solo propios':'Todos')}</small></label>`).join('')}</fieldset>`).join('')}</div></section>`;
    return camposExamen(catalogos,permiso('examenes','crear'));
  }
  async function abrir(item) {
    $('#gestion-dialog').classList.toggle('exam-dialog',modulo==='examenes');
    let editorExamen;
    const lectura=item&&(!permiso(modulo,'editar')||(modulo==='roles'&&item.codigo==='administrador'));
    $('#gestion-titulo').textContent=(item?(lectura?'Ver ':'Editar '):'Nuevo ')+singular[modulo];
    $('#gestion-cuerpo').innerHTML=`<form id="form-gestion"><div id="persona-encontrada" class="lookup-notice" data-kind="success" role="status" hidden></div><div class="form-grid">${modulo==='medicos'||modulo==='usuarios'?camposPersona():''}${camposExtra(item)}</div><div class="error-message" role="alert" hidden></div><div class="form-footer"><button type="button" class="btn btn-secondary" id="cancelar-gestion">Cerrar</button>${lectura?'':'<button class="btn btn-primary" type="submit">Guardar</button>'}</div></form>`;
    const form=$('#form-gestion');$('#cancelar-gestion').onclick=()=>$('#gestion-dialog').close();
    if(item) for(const entrada of form.querySelectorAll('[name]')) {if(entrada.type==='checkbox'||entrada.type==='radio')continue;if(item[entrada.name]!=null)entrada.value=item[entrada.name];}
    if(modulo==='medicos')for(const s of item?.especialidades||[]){form.querySelector(`[name=especialidad][value="${s.idEspecialidad}"]`).checked=true;if(s.principal)form.querySelector(`[name=principal][value="${s.idEspecialidad}"]`).checked=true;}
    if(modulo==='usuarios')for(const rol of item?.roles||[])form.querySelector(`[name=rol][value="${rol.idRol}"]`).checked=true;
    if(modulo==='roles'){for(const id of item?.permisos||[])form.querySelector(`[name=permiso][value="${id}"]`)?.setAttribute('checked','');if(item)form.elements.codigo.readOnly=true;}
    if(modulo==='medicos'||modulo==='usuarios'){configurarValidacion(form,modulo==='usuarios'&&!item);ojos(form);if(!item)buscarPersona(form);}
    if(modulo==='examenes'){
      editorExamen=montarEditorExamen(form,item?.parametros||[],{soloLectura:lectura,api});
    }
    if(lectura)form.querySelectorAll('input,select,textarea,button:not(#cancelar-gestion):not([data-tab]):not([data-referencias])').forEach(i=>i.disabled=true);
    if($('#agregar-catalogo'))$('#agregar-catalogo').onclick=async()=>{
      const boton=$('#agregar-catalogo');boton.disabled=true;
      try{
        const resultado=await api('/'+modulo+'/catalogos',{method:'POST',body:JSON.stringify({nombre:form.elements.nuevoCatalogo.value})});
        catalogos=await api('/'+modulo+'/catalogos');
        if(modulo==='examenes'){
          form.elements.idCategoriaExamen.innerHTML='<option value="">Seleccionar</option>'+catalogos.categorias.map(c=>opcion(c.idCategoriaExamen,c.nombre)).join('');
          form.elements.idCategoriaExamen.value=resultado.id;$('#categoria-nueva').hidden=true;$('#mostrar-categoria')?.setAttribute('aria-expanded','false');
        }else{
          const nueva=catalogos.especialidades.find(s=>s.idEspecialidad===resultado.id),label=document.createElement('label');
          label.innerHTML=`<input type="checkbox" name="especialidad" value="${nueva.idEspecialidad}" checked> ${e(nueva.nombre)} <span class="principal-option"><input type="radio" name="principal" value="${nueva.idEspecialidad}"> Principal</span>`;
          form.querySelector('.check-list .muted')?.remove();form.querySelector('.check-list').append(label);
          if(!form.querySelector('[name=principal]:checked'))label.querySelector('[name=principal]').checked=true;
        }
        form.elements.nuevoCatalogo.value='';aviso('Catálogo actualizado.');
      }
      catch(error){errores(form,error);}finally{boton.disabled=false;}
    };
    form.onsubmit=async ev=>{
      ev.preventDefault();if(modulo==='examenes'&&!editorExamen.validar())return;const boton=form.querySelector('[type=submit]');boton.disabled=true;
      try {
        const datos=h.datos(form);delete datos.nuevoCatalogo;delete datos.especialidad;delete datos.principal;delete datos.rol;delete datos.permiso;
        if(modulo==='medicos')datos.especialidades=[...form.querySelectorAll('[name=especialidad]:checked')].map(i=>({idEspecialidad:Number(i.value),principal:form.querySelector('[name=principal]:checked')?.value===i.value}));
        if(modulo==='usuarios')datos.roles=[...form.querySelectorAll('[name=rol]:checked')].map(i=>Number(i.value));
        if(modulo==='roles')datos.permisos=[...form.querySelectorAll('[name=permiso]:checked')].map(i=>Number(i.value));
        if(modulo==='examenes'){datos.precioActual=editorExamen.precio();datos.parametros=editorExamen.datos();}
        const id=item?.[claves[modulo]];await api('/'+modulo+(id?'/'+id:''),{method:id?'PUT':'POST',body:JSON.stringify(datos)});$('#gestion-dialog').close();aviso('Registro guardado.');cargar();
      } catch(error){errores(form,error);}finally{boton.disabled=false;}
    };
    $('#gestion-dialog').showModal();
  }
  function buscarPersona(form) {
    let secuencia=0;
    const numero=form.elements.numeroDocumento,tipo=form.elements.tipoDocumento;
    numero.addEventListener('blur',async()=>{
      const actual=++secuencia;if(!numero.value||!numero.checkValidity())return;
      try{
        const respuesta=await api('/'+modulo+'/persona?'+new URLSearchParams({tipoDocumento:tipo.value,numeroDocumento:numero.value.trim()}));if(actual!==secuencia||!raiz.contains(form))return;
        if(respuesta.persona){for(const entrada of form.querySelectorAll('[name]'))if(respuesta.persona[entrada.name]!=null&&entrada.name!=='nombreUsuario')entrada.value=respuesta.persona[entrada.name];const avisoPersona=$('#persona-encontrada');avisoPersona.hidden=false;avisoPersona.textContent='Persona encontrada';}
      }catch(error){errores(form,error);}
    });
  }
  function confirmar(item){
    $('#gestion-titulo').textContent='Cambiar estado';$('#gestion-cuerpo').innerHTML=`<p>¿Deseas ${item.activo?'desactivar':'activar'} este registro? Su historial se conservará.</p><div class="error-message" hidden role="alert"></div><div class="form-footer"><button class="btn btn-secondary" id="cancelar-estado">Cancelar</button><button class="btn btn-primary" id="aceptar-estado">Confirmar</button></div>`;$('#cancelar-estado').onclick=()=>$('#gestion-dialog').close();$('#aceptar-estado').onclick=async()=>{const boton=$('#aceptar-estado');boton.disabled=true;try{await api('/'+modulo+'/'+item[claves[modulo]]+'/estado',{method:'PATCH',body:JSON.stringify({activo:!item.activo})});$('#gestion-dialog').close();aviso('Estado actualizado.');cargar();}catch(error){const alerta=$('#gestion-cuerpo .error-message');alerta.hidden=false;alerta.textContent=error.message;}finally{boton.disabled=false;}};$('#gestion-dialog').showModal();
  }
  await cargar();
}

export async function mostrarPerfil(h) {
  const {raiz,api,marco,camposPersona,contrasena,configurarValidacion,ojos,aviso}=h;
  const perfil=await api('/perfil');if(!h.vigente())return;actualizarFoto(h.estado,perfil.foto,raiz);
  raiz.innerHTML=marco('perfil',`<main class="content">${encabezado('Mi perfil','Mantén tus datos personales y tu cuenta actualizados.')}<div class="profile-layout"><section class="panel profile-photo"><div class="profile-image" id="foto-actual" data-foto-usuario>${perfil.foto?`<img src="${e(h.estado.foto)}" alt="Foto de perfil">`:icono('Users')}</div><h2>${e(perfil.nombres+' '+perfil.apellidos)}</h2><p class="muted">${e(h.estado.usuario.nombreUsuario)}</p><label class="btn btn-secondary">Cambiar foto<input class="sr-only" id="archivo-foto" type="file" accept="image/png,image/jpeg,image/webp"></label><small>PNG, JPG o WebP · hasta 2 MB</small></section><section class="panel padded"><h2>Información personal</h2><form id="form-perfil"><div class="form-grid">${camposPersona()}</div><div class="error-message" role="alert" hidden></div><div class="form-footer"><button class="btn btn-primary">Guardar cambios</button></div></form></section></div><section class="panel padded password-section"><h2>Cambiar contraseña</h2><form id="form-clave"><div class="form-grid">${contrasena('actual','Contraseña actual *')}${contrasena('contrasena','Nueva contraseña *')}${contrasena('confirmarContrasena','Confirmar nueva contraseña *')}${politicaContrasena()}</div><div class="error-message" role="alert" hidden></div><div class="form-footer"><button class="btn btn-primary">Actualizar contraseña</button></div></form></section></main>`);
  const form=raiz.querySelector('#form-perfil');for(const i of form.querySelectorAll('[name]'))i.value=perfil[i.name]||'';form.elements.tipoDocumento.disabled=true;form.elements.numeroDocumento.readOnly=true;configurarValidacion(form);
  form.onsubmit=async ev=>{ev.preventDefault();await guardarFormulario(form,()=>api('/perfil',{method:'PUT',body:JSON.stringify({...h.datos(form),tipoDocumento:perfil.tipoDocumento})}),h,'Datos actualizados.');};
  const clave=raiz.querySelector('#form-clave');configurarValidacion(clave,true);ojos(clave);clave.elements.actual.autocomplete='current-password';clave.onsubmit=async ev=>{ev.preventDefault();await guardarFormulario(clave,()=>api('/perfil/contrasena',{method:'PUT',body:JSON.stringify(h.datos(clave))}),h,'Contraseña actualizada.');if(clave.dataset.guardado){h.estado.usuario=null;location.hash='#/login';}};
  raiz.querySelector('#archivo-foto').onchange=async ev=>{
    const entrada=ev.target,archivo=entrada.files[0],usuario=h.estado.usuario.idUsuario;
    if(!archivo)return;
    entrada.disabled=true;
    try{
      const imagen=await leerImagen(archivo);
      await api('/perfil/foto',{method:'PUT',body:JSON.stringify({imagen})});
      const actualizado=await api('/perfil');
      if(h.estado.usuario?.idUsuario!==usuario)return;
      actualizarFoto(h.estado,actualizado.foto,raiz);
      aviso('Foto actualizada.');
    }catch(error){aviso(error.message);}
    finally{entrada.disabled=false;entrada.value='';}
  };
}

export async function mostrarLaboratorio(h) {
  const {raiz,api,marco,permiso}=h;const datos=await api('/laboratorio');if(!h.vigente())return;
  raiz.innerHTML=marco('laboratorio',`<main class="content">${encabezado('Información del laboratorio','Personaliza la identidad y los datos de contacto de tu laboratorio.')}<section class="panel padded lab-settings"><form id="form-laboratorio"><div class="form-grid">${campo('nombre','Nombre del laboratorio *','text','required maxlength="150"')}${campo('direccion','Dirección *','text','required maxlength="250"')}${campo('telefono','Teléfono','tel','maxlength="25"')}${campo('correo','Correo electrónico','email','maxlength="254"')}${campo('ruc','RUC *','text','required inputmode="numeric" pattern="[0-9]{10}001" maxlength="13"')}${seleccion('zonaHoraria','Zona horaria *',opcion('America/Guayaquil','Ecuador continental')+opcion('Pacific/Galapagos','Galápagos')+opcion('UTC','UTC'))}</div><div class="error-message" role="alert" hidden></div><div class="form-footer">${permiso('laboratorio','editar')?'<button class="btn btn-primary">Guardar información</button>':''}</div></form><div class="logo-settings"><h2>Logo del laboratorio</h2><div class="logo-preview" id="logo-preview">${h.estado.marca.logo?`<img src="/api/marca/logo?v=${Date.now()}" alt="Logo del laboratorio">`:'Sin logo personalizado'}</div><label class="btn btn-secondary">Seleccionar logo<input type="file" class="sr-only" id="archivo-logo" accept="image/png,image/jpeg,image/webp" ${permiso('laboratorio','editar')?'':'disabled'}></label><p class="detail-note">PNG, JPG o WebP de hasta 2 MB. Guarda primero la información del laboratorio.</p></div></section></main>`);
  const form=raiz.querySelector('#form-laboratorio');for(const i of form.querySelectorAll('[name]'))i.value=datos?.[i.name]??(i.name==='zonaHoraria'?'America/Guayaquil':'');if(!permiso('laboratorio','editar'))form.querySelectorAll('input,select').forEach(i=>i.disabled=true);
  form.onsubmit=async ev=>{ev.preventDefault();await guardarFormulario(form,()=>api('/laboratorio',{method:'PUT',body:JSON.stringify(h.datos(form))}),h,'Información del laboratorio actualizada.');h.estado.marca=await api('/marca');actualizarIdentidad(h.estado);};
  raiz.querySelector('#archivo-logo').onchange=async ev=>{try{const imagen=await leerImagen(ev.target.files[0]);await api('/laboratorio/logo',{method:'PUT',body:JSON.stringify({imagen})});h.estado.marca=await api('/marca');actualizarIdentidad(h.estado);raiz.querySelector('#logo-preview').innerHTML=`<img src="/api/marca/logo?v=${Date.now()}" alt="Logo del laboratorio">`;h.aviso('Logo actualizado.');}catch(error){h.aviso(error.message);}};
}

async function guardarFormulario(form,guardar,h,mensaje){const boton=form.querySelector('button[type=submit],.form-footer button');boton.disabled=true;delete form.dataset.guardado;try{await guardar();form.dataset.guardado='si';h.aviso(mensaje);}catch(error){h.errores(form,error);}finally{boton.disabled=false;}}
async function leerImagen(archivo){if(!archivo)throw new Error('Selecciona una imagen.');if(archivo.size>2*1024*1024)throw new Error('La imagen debe ocupar como máximo 2 MB.');return await new Promise((resolver,rechazar)=>{const lector=new FileReader();lector.onload=()=>resolver(lector.result);lector.onerror=()=>rechazar(new Error('No se pudo leer la imagen.'));lector.readAsDataURL(archivo);});}
