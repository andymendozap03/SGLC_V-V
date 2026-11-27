import { cedulaError, passwordError, passwordStrength } from './validation.js';
const root = document.querySelector('#app');
const state = { user: null, bootstrap: false, page: 1, q: '', estado: 'todos', request: 0 };
const $ = (selector, parent = document) => parent.querySelector(selector);
const brand = '<div class="brand"><img src="/assets/logo.svg" alt=""><span>MediLab<span class="text-brand">.</span></span></div>';
let toastTimer;
let patientLookup;
function toast(message) { const el = $('#toast'); el.textContent = message; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 4500); }
async function api(path, options = {}) {
  let response;
  try { response = await fetch('/api' + path, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } }); }
  catch { throw new Error('No se pudo conectar con el servidor. Comprueba que MediLab esté iniciado.'); }
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && state.user) { state.user = null; location.hash = '#/login'; }
    const error = new Error(result.errors?.map(e => e.message).join(' · ') || result.message || 'No se pudo completar la operación.');
    error.status = response.status;
    error.fields = result.errors || [];
    throw error;
  }
  return result;
}
const has = (action, all = false) => state.user?.permisos.some(p => p.modulo === 'pacientes' && p.accion === action && (!all || p.alcance === 'todos'));
const field = (name, label, type = 'text', extra = '') => `<label class="field">${label}<input name="${name}" type="${type}" ${extra}></label>`;
function personFields() {
  return `<label class="field">Tipo de documento *<select name="tipoDocumento" required><option value="cedula">Cédula</option><option value="pasaporte">Pasaporte</option><option value="otro">Otro</option></select></label>
  ${field('numeroDocumento','Número de documento *','text','required maxlength="25" autocomplete="off"')}
  ${field('nombres','Nombres *','text','required maxlength="150" autocomplete="given-name"')}
  ${field('apellidos','Apellidos *','text','required maxlength="150" autocomplete="family-name"')}
  ${field('fechaNacimiento','Fecha de nacimiento *','date','required min="1900-01-01" max="'+new Date().toISOString().slice(0,10)+'" autocomplete="bday"')}
  <label class="field">Sexo *<select name="sexo" required><option value="">Seleccionar</option><option value="femenino">Femenino</option><option value="masculino">Masculino</option><option value="intersexual">Intersexual</option><option value="no_informado">No informado</option></select></label>
  ${field('telefono','Teléfono','tel','maxlength="25" autocomplete="tel"')}
  ${field('correo','Correo electrónico','email','maxlength="254" autocomplete="email"')}
  <label class="field full">Dirección<input name="direccion" maxlength="250" autocomplete="street-address"></label>`;
}
const eyeIcon = (visible = false) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${visible ? '<path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A11 11 0 0 1 12 5c7 0 10 7 10 7a17 17 0 0 1-3.1 4.1M6.5 6.5A18 18 0 0 0 2 12s3 7 10 7a11 11 0 0 0 5.5-1.5"/>' : '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>'}</svg>`;
const eyeButton = () => `<button type="button" class="password-toggle" aria-label="Mostrar contraseña" title="Mostrar contraseña" aria-pressed="false">${eyeIcon()}</button>`;
function passwordField(name, label) {
  return `<label class="field">${label}<span class="password-wrap"><input name="${name}" type="password" required autocomplete="new-password">${eyeButton()}</span><small id="hint-${name}" class="field-hint" aria-live="polite"></small></label>`;
}
function bindPassword(parent) {
  parent.querySelectorAll('.password-toggle').forEach(btn => btn.addEventListener('click', () => {
    const input = btn.previousElementSibling; input.type = input.type === 'password' ? 'text' : 'password';
    const visible = input.type === 'text';
    btn.innerHTML = eyeIcon(visible); btn.setAttribute('aria-label', visible ? 'Ocultar contraseña' : 'Mostrar contraseña'); btn.title=btn.getAttribute('aria-label'); btn.setAttribute('aria-pressed',String(visible));
  }));
}
function clearFieldErrors(form) {
  form.querySelectorAll('[aria-invalid]').forEach(input => input.removeAttribute('aria-invalid'));
  form.querySelectorAll('.server-field-error').forEach(el => el.remove());
}
function errorBox(form, error) {
  clearFieldErrors(form);
  const el = $('.error-message', form); el.textContent = error.message; el.hidden = false;
  for (const issue of error.fields || []) {
    const input = form.elements.namedItem(issue.field);
    if (!input || !input.closest) continue;
    input.setAttribute('aria-invalid', 'true');
    const hint = document.createElement('small'); hint.className = 'server-field-error'; hint.textContent = issue.message;
    input.closest('.field').append(hint);
  }
}
function bindValidation(form, registration = false) {
  const number = form.elements.namedItem('numeroDocumento');
  const type = form.elements.namedItem('tipoDocumento');
  const password = registration ? form.elements.namedItem('contrasena') : null;
  const confirm = registration ? form.elements.namedItem('confirmarContrasena') : null;
  const username = registration ? form.elements.namedItem('nombreUsuario') : null;
  if (number) {
    const hint = document.createElement('small'); hint.id='hint-documento';hint.className='field-hint';hint.setAttribute('aria-live','polite');number.closest('.field').append(hint);number.setAttribute('aria-describedby',hint.id);
    const updateDocument = (show = false) => {
      const cedula = type.value === 'cedula'; number.maxLength=cedula?10:25;number.inputMode=cedula?'numeric':'text';
      // No se recorta el valor al cambiar de tipo: un dato invalido se explica, no se altera.
      const message = cedula && number.value.trim() ? cedulaError(number.value.trim()) : '';
      number.setCustomValidity(message);
      hint.textContent=show && message ? message : cedula ? 'Cédula ecuatoriana: 10 dígitos, incluido el verificador.' : 'Escribe el número de tu documento.';
      hint.classList.toggle('invalid-hint', Boolean(show && message));
    };
    number.addEventListener('input',()=>updateDocument(false));number.addEventListener('blur',()=>updateDocument(true));type.addEventListener('change',()=>updateDocument(true));updateDocument();
  }
  if (username) {
    const updateUsername = () => username.setCustomValidity(username.value && !/^[a-zA-Z0-9._-]{3,50}$/.test(username.value) ? 'El nombre de usuario debe tener entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo; sin espacios.' : '');
    username.addEventListener('input',updateUsername);
  }
  if (password) {
    const updatePasswords = () => {
      const message = passwordError(password.value); password.setCustomValidity(message);
      const hint = $('#hint-contrasena',form);hint.textContent=password.value ? message || 'La contraseña cumple los requisitos.' : 'Mínimo 10 caracteres. Se permiten espacios, tildes y símbolos; no es obligatorio combinarlos.';
      hint.classList.toggle('invalid-hint',Boolean(password.value && message));password.setAttribute('aria-describedby',hint.id);
      const strength=passwordStrength(password.value); const meter=$('#password-strength',form);
      meter.dataset.level=strength.level;meter.setAttribute('aria-valuenow',strength.level);meter.setAttribute('aria-valuetext',strength.label);
      $('#strength-label',form).textContent=strength.label;
      $('#password-length-rule',form).classList.toggle('met',Array.from(password.value).length>=10);
      $('#password-bytes-rule',form).classList.toggle('met',Boolean(password.value)&&new TextEncoder().encode(password.value).length<=72);
      const mismatch=confirm.value && confirm.value!==password.value;confirm.setCustomValidity(mismatch?'Las contraseñas no coinciden. Vuelve a escribir la misma contraseña.':'');
      const confirmation=$('#hint-confirmarContrasena',form);confirmation.textContent=confirm.value ? mismatch?'Las contraseñas no coinciden.':'Las contraseñas coinciden.':'';confirmation.classList.toggle('invalid-hint',Boolean(mismatch));confirm.setAttribute('aria-describedby',confirmation.id);
    };
    password.addEventListener('input',updatePasswords);confirm.addEventListener('input',updatePasswords);updatePasswords();
  }
  form.addEventListener('input',()=>{ clearFieldErrors(form);$('.error-message',form).hidden=true; });
}
function formData(form) { return Object.fromEntries(new FormData(form)); }
function bindPersonaLookup(form) {
  const number=form.elements.namedItem('numeroDocumento');const type=form.elements.namedItem('tipoDocumento');
  const names=['nombres','apellidos','fechaNacimiento','sexo','telefono','correo','direccion'];
  const notice=document.createElement('div');notice.id='persona-lookup';notice.className='lookup-notice';notice.setAttribute('role','status');notice.hidden=true;form.prepend(notice);
  let timer,controller,sequence=0,linked=null,linkedValues={},lastKey='',busy=false,failed=false;
  const button=()=>$('#save-patient');
  const locked=()=>busy||failed||Boolean(linked?.idPaciente);
  function unlock(clear=false) {
    for(const name of names) { const input=form.elements.namedItem(name);if(clear&&linked&&input.value===linkedValues[name]) input.value='';input.readOnly=false;if(input.tagName==='SELECT') input.disabled=false; }
    linked=null;linkedValues={};
  }
  function cancel() { clearTimeout(timer);controller?.abort();sequence++;busy=false; }
  function reset() { cancel();unlock();failed=false;lastKey='';notice.hidden=true;button().disabled=false; }
  function show(message,kind='info') { notice.replaceChildren(document.createTextNode(message));notice.dataset.kind=kind;notice.hidden=false; }
  async function lookup(key,request) {
    controller=new AbortController();
    try {
      const result=await api('/personas/por-documento?'+new URLSearchParams({tipoDocumento:type.value,numeroDocumento:number.value.trim()}),{signal:controller.signal});
      if(request!==sequence||!$('#patient-dialog')?.open||!root.contains(form)) return;
      lastKey=key;busy=false;failed=false;
      if(result.persona) {
        linked=result.persona;
        for(const name of names) { const input=form.elements.namedItem(name);input.value=linked[name]||'';linkedValues[name]=input.value;if(input.tagName==='SELECT') input.disabled=true;else input.readOnly=true; }
        show(linked.idPaciente ? 'Esta persona ya está registrada como paciente. Cierra este formulario y utiliza Editar en el directorio para actualizarla.' : 'Persona encontrada. Sus datos se completaron automáticamente; al guardar se agregará su perfil de paciente sin duplicar la persona. Podrás actualizar los datos desde Editar.',linked.idPaciente?'warning':'success');
      } else { show('No existe una persona con esta cédula. Completa los datos para registrarla.'); }
      button().disabled=locked();
    } catch(error) {
      if(request!==sequence||controller.signal.aborted||!root.contains(form)) return;
      busy=false;failed=true;button().disabled=true;show('No se pudo consultar la cédula. '+error.message,'warning');
      const retry=document.createElement('button');retry.type='button';retry.className='btn btn-link';retry.textContent='Reintentar búsqueda';retry.onclick=()=>schedule(true);notice.append(retry);
    }
  }
  function schedule(immediate=false) {
    if(form.dataset.mode!=='create') return;
    const key=type.value+':'+number.value.trim();
    if(key===lastKey&&!failed) return;
    lastKey='';
    cancel();unlock(true);failed=false;notice.hidden=true;
    if(type.value!=='cedula'||cedulaError(number.value.trim())) { lastKey='';button().disabled=false;return; }
    busy=true;button().disabled=true;show('Buscando persona por cédula…');const request=sequence;
    if(immediate) lookup(key,request);else timer=setTimeout(()=>lookup(key,request),350);
  }
  number.addEventListener('input',()=>schedule());number.addEventListener('blur',()=>schedule(true));type.addEventListener('change',()=>schedule());
  $('#patient-dialog').addEventListener('close',cancel);
  return {reset,canSave:()=>form.dataset.mode!=='create'||!locked()};
}
function authView(register) {
  const initial = register && state.bootstrap;
  root.innerHTML = `<main class="auth-layout">
  <aside class="auth-story">${brand}<div><div class="story-symbol" aria-hidden="true">✳</div><div class="eyebrow">LABORATORIO CLÍNICO</div><h1>El cuidado empieza<br>con una buena<br><span>conexión.</span></h1><p>Pacientes, información y atención en un mismo lugar. Más orden para tu laboratorio, más tiempo para las personas.</p></div><div class="story-footer">MediLab · Gestión de laboratorio clínico</div></aside>
  <section class="auth-panel"><div class="auth-card ${register ? '' : 'narrow'}"><div class="eyebrow text-brand">${initial ? 'BIENVENIDO A MEDILAB' : register ? 'TU ESPACIO DE SALUD' : 'QUÉ BUENO TENERTE AQUÍ'}</div><h2>${initial ? 'Configura tu laboratorio' : register ? 'Crea tu cuenta' : 'Inicia sesión'}</h2><p class="auth-intro">${initial ? 'Registra la primera cuenta para comenzar a trabajar.' : register ? 'Regístrate como paciente y mantén tus datos actualizados.' : 'Ingresa tus credenciales para acceder a tu espacio.'}</p>
  ${initial ? '<div class="notice"><strong>Primera cuenta · Administrador</strong><br>Esta cuenta tendrá los permisos iniciales de administración del laboratorio.</div>' : ''}
  <form id="auth-form"><div class="form-grid">${register ? personFields() : ''}
  <label class="field full">Nombre de usuario *<input name="nombreUsuario" required minlength="3" maxlength="50" autocomplete="username" placeholder="${register ? 'Elige tu nombre de usuario' : 'Tu nombre de usuario'}">${register ? '<small class="field-hint">Entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo. Sin espacios.</small>' : ''}</label>
  ${register ? passwordField('contrasena','Contraseña *') + passwordField('confirmarContrasena','Confirmar contraseña *') : `<label class="field full">Contraseña *<span class="password-wrap"><input name="contrasena" type="password" required autocomplete="current-password" placeholder="Tu contraseña">${eyeButton()}</span></label>`}
  ${register ? `<section class="password-policy full" aria-label="Política de contraseña"><div class="strength-heading"><strong>Seguridad estimada</strong><span id="strength-label">Sin evaluar</span></div><div id="password-strength" class="strength-meter" data-level="0" role="meter" aria-label="Nivel de seguridad estimado de la contraseña" aria-valuemin="0" aria-valuemax="4" aria-valuenow="0" aria-valuetext="Sin evaluar"><i></i><i></i><i></i><i></i></div><ul class="password-rules"><li id="password-length-rule">Al menos 10 caracteres.</li><li id="password-bytes-rule">Máximo 72 bytes; las tildes y emojis ocupan más de un byte.</li></ul><p><strong>Caracteres permitidos:</strong> letras mayúsculas y minúsculas (incluidas ñ y tildes), números, espacios y símbolos como <code>! @ # $ % &amp; * ? . _ - +</code>.</p><p>No es obligatorio combinarlos. Para mayor seguridad, usa una frase larga y evita secuencias o repeticiones. El nivel es orientativo; las dos reglas anteriores son los requisitos.</p></section>` : ''}
  </div>${register ? '<p class="text-xs muted mt-3">Las contraseñas deben coincidir exactamente, incluidos los espacios. Los campos con * son obligatorios.</p>' : ''}<div class="error-message" role="alert" hidden></div><button class="btn btn-primary w-full mt-6" type="submit">${initial ? 'Crear cuenta de administrador' : register ? 'Crear mi cuenta' : 'Entrar a MediLab'} <span aria-hidden="true">→</span></button></form>
  ${initial ? '' : `<p class="auth-switch">${register ? '¿Ya tienes una cuenta? <a href="#/login">Inicia sesión</a>' : '¿Eres paciente y aún no tienes cuenta? <a href="#/registro">Regístrate</a>'}</p>`}</div></section></main>`;
  const form = $('#auth-form'); bindPassword(form); bindValidation(form,register);
  form.addEventListener('submit', async event => {
    event.preventDefault(); const btn = $('button[type=submit]', form); btn.disabled = true; $('.error-message',form).hidden = true;
    try {
      await api(register ? '/auth/register' : '/auth/login', { method:'POST', body:JSON.stringify(formData(form)) });
      state.user = await api('/auth/session'); state.bootstrap = false; state.q = ''; state.page = 1;
      location.hash = '#/pacientes';
      toast(register ? 'Tu cuenta está lista. Bienvenido a MediLab.' : 'Bienvenido de nuevo.');
    } catch (error) { errorBox(form,error); }
    finally { btn.disabled = false; }
  });
}
function shell() {
  const all = has('consultar',true);
  root.innerHTML = `<div class="shell"><aside class="sidebar">${brand}<nav aria-label="Menú principal"><p class="nav-label">ESPACIO DE TRABAJO</p><button class="nav-item" aria-current="page"><span class="nav-icon" aria-hidden="true">♧</span>${all ? 'Pacientes' : 'Mi perfil'}</button></nav><div class="sidebar-bottom"><div class="side-note"><strong>La atención empieza aquí.</strong>Información organizada para acompañar mejor a cada paciente.</div><button class="btn btn-secondary w-full" id="logout">Cerrar sesión <span aria-hidden="true">↗</span></button></div></aside>
  <div><header class="topbar"><div class="breadcrumb">Mi espacio <span class="mx-2">/</span> <strong>${all ? 'Pacientes' : 'Mi perfil'}</strong></div><div class="user-profile"><div class="avatar" id="initials"></div><div><strong id="display-name"></strong><small id="display-role"></small></div></div></header>
  <main class="content"><div class="page-heading"><div><h1>${all ? 'Pacientes' : 'Mi perfil de paciente'}</h1><p>${all ? 'Cada paciente, una atención más cercana.' : 'Consulta y mantén actualizada tu información personal.'}</p></div>${has('crear',true) ? '<button class="btn btn-primary" id="new-patient"><span aria-hidden="true">＋</span> Nuevo paciente</button>' : ''}</div>
  <div class="overview"><section class="welcome"><div class="eyebrow text-brand">CUIDAMOS CADA DETALLE</div><h2>${all ? 'Personas primero. Siempre.' : 'Tu información, a tu alcance.'}</h2><p>${all ? 'Organiza los datos de tus pacientes y mantén su información al día, desde un solo lugar.' : 'Revisa tus datos de identificación y contacto para que podamos brindarte una mejor atención.'}</p></section><section class="stat-card"><div class="eyebrow muted">${all ? 'PACIENTES EN LA VISTA' : 'MI ESPACIO'}</div><div class="number" id="total-count">—</div><p>${all ? 'Registros según tu búsqueda actual' : 'Perfil personal de paciente'}</p></section></div>
  <section class="panel"><div class="panel-title">${all ? 'Directorio de pacientes' : 'Mis datos personales'}<span class="count-badge" id="table-count">—</span></div>
  <form class="filters" id="search-form" role="search"><label class="sr-only" for="patient-search">Buscar pacientes</label><input class="search-input" type="search" id="patient-search" name="q" placeholder="Buscar por nombre, apellido o documento" maxlength="100"><label class="sr-only" for="filter-state">Estado</label><select id="filter-state"><option value="todos">Todos los estados</option><option value="activos">Activos</option><option value="inactivos">Inactivos</option></select><button class="btn btn-secondary" type="submit">Buscar</button></form>
  <div id="list-error" class="error-message mx-6" role="alert" hidden></div><div class="table-scroll"><table><thead><tr><th>Paciente</th><th>Documento</th><th>Contacto</th><th>Estado</th><th>Acciones</th></tr></thead><tbody id="patient-rows"></tbody></table></div><div id="empty" class="empty" hidden></div>
  <footer class="table-footer"><span id="result-range"></span><div class="pagination"><button class="btn btn-secondary" id="previous" aria-label="Página anterior">←</button><span id="page-label"></span><button class="btn btn-secondary" id="next" aria-label="Página siguiente">→</button></div></footer></section><div class="footnote"><span>MediLab · Laboratorio clínico</span><span>La información de tus pacientes, en buenas manos.</span></div></main></div></div>
  <dialog id="patient-dialog" aria-labelledby="dialog-title"><div class="dialog-header"><h2 id="dialog-title"></h2><button class="btn btn-link" id="close-dialog" aria-label="Cerrar">✕</button></div><div class="dialog-body"><p class="detail-note">Los campos con * son obligatorios. Los datos de identificación se comparten con los demás perfiles de esta persona.</p><form id="patient-form"><div class="form-grid">${personFields()}</div><div class="error-message" role="alert" hidden></div><div class="form-footer"><button type="button" class="btn btn-secondary" id="cancel-dialog">Cerrar</button><button type="submit" class="btn btn-primary" id="save-patient">Guardar paciente</button></div></form></div></dialog>
  <dialog id="confirm-dialog" aria-labelledby="confirm-title"><div class="dialog-header"><h2 id="confirm-title">Cambiar estado del paciente</h2></div><div class="dialog-body"><p id="confirm-message" class="text-sm leading-6"></p><div id="confirm-error" class="error-message" role="alert" hidden></div><div class="form-footer"><button class="btn btn-secondary" id="cancel-state">Cancelar</button><button class="btn btn-primary" id="confirm-state">Confirmar cambio</button></div></div></dialog>`;
  $('#display-name').textContent = `${state.user.nombres} ${state.user.apellidos}`;
  $('#initials').textContent = (state.user.nombres[0] + state.user.apellidos[0]).toUpperCase();
  $('#display-role').textContent = state.user.roles.join(' · ') || 'Sin rol asignado';
  $('#patient-search').value = state.q; $('#filter-state').value = state.estado;
  $('#logout').addEventListener('click', async () => {
    try { await api('/auth/logout',{method:'POST',body:'{}'}); state.user = null; location.hash = '#/login'; }
    catch(error) { toast(error.message); }
  });
  $('#new-patient')?.addEventListener('click', () => openPatient());
  bindValidation($('#patient-form'));
  patientLookup=bindPersonaLookup($('#patient-form'));
  $('#search-form').addEventListener('submit', event => { event.preventDefault(); state.q = $('#patient-search').value.trim(); state.estado = $('#filter-state').value; state.page=1; loadPatients(); });
  $('#filter-state').addEventListener('change', () => $('#search-form').requestSubmit());
  $('#previous').addEventListener('click', () => { state.page--; loadPatients(); });
  $('#next').addEventListener('click', () => { state.page++; loadPatients(); });
  $('#close-dialog').addEventListener('click', () => $('#patient-dialog').close());
  $('#cancel-dialog').addEventListener('click', () => $('#patient-dialog').close());
  $('#cancel-state').addEventListener('click', () => $('#confirm-dialog').close());
  loadPatients();
}
function cell(row, text, tag = 'td') { const el = document.createElement(tag); el.textContent = text; row.append(el); return el; }
function renderPatientRow(patient) {
      const row = document.createElement('tr'); const name = cell(row,''); const strong = document.createElement('strong');strong.textContent=`${patient.nombres} ${patient.apellidos}`;const small = document.createElement('small');small.textContent='Paciente #'+String(patient.idPaciente).padStart(4,'0'); name.append(strong,small);
      cell(row,patient.numeroDocumento); const contact=cell(row,'');const phone=document.createElement('div');phone.textContent=patient.telefono || 'Sin teléfono';const email=document.createElement('small');email.textContent=patient.correo || 'Sin correo';contact.append(phone,email);
      const status=cell(row,''); const badge=document.createElement('span');badge.className='status'+(patient.activo?'':' off');badge.textContent=patient.activo?'Activo':'Inactivo';status.append(badge);
      const actions=cell(row,''); const group=document.createElement('div');group.className='row-actions';actions.append(group);
      const own=patient.idPersona===state.user.idPersona;
      const editable=has('editar',true)||(has('editar')&&own);
      const view=document.createElement('button');view.className='btn btn-link';view.textContent=editable?'Editar':'Ver datos';view.setAttribute('aria-label',`${view.textContent} de ${patient.nombres} ${patient.apellidos}`);view.addEventListener('click',()=>openPatient(patient.idPaciente, !editable));group.append(view);
      if(has('activar',true)) { const toggle=document.createElement('button');toggle.className='btn btn-link muted';toggle.textContent=patient.activo?'Desactivar':'Activar';toggle.addEventListener('click',()=>changeState(patient));group.append(toggle); }
      return row;
}
function renderEmptyPatients(result) {
    if(!result.items.length) { const heading = document.createElement('strong');heading.textContent=state.q || state.estado!=='todos' ? 'No encontramos coincidencias' : 'Todavía no hay pacientes'; $('#empty').append(heading,document.createTextNode(has('crear',true) ? 'Registra un nuevo paciente para comenzar, o ajusta tu búsqueda.' : 'No hay un perfil de paciente disponible para esta cuenta.')); }
}
async function loadPatients() {
  const request = ++state.request;
  $('#previous').disabled = true; $('#next').disabled = true;
  $('#list-error').hidden = true; $('#patient-rows').replaceChildren(); $('#empty').hidden=false; $('#empty').textContent='Cargando pacientes…';
  if (!has('consultar')) { $('#empty').textContent='Tu cuenta aún no tiene permiso para consultar pacientes. Contacta al administrador.'; $('#total-count').textContent='—'; return; }
  try {
    const result = await api('/pacientes?' + new URLSearchParams({ q:state.q,page:state.page,estado:state.estado }));
    if(request!==state.request || !$('#patient-rows')) return;
    if (result.total > 0 && result.items.length === 0 && state.page > 1) { state.page--; return loadPatients(); }
    $('#total-count').textContent = result.total; $('#table-count').textContent=result.total;
    $('#empty').hidden = result.items.length>0;
    $('#empty').replaceChildren();
    renderEmptyPatients(result);
    for (const patient of result.items) $('#patient-rows').append(renderPatientRow(patient));
    const pages=Math.max(1,Math.ceil(result.total/10)); $('#page-label').textContent=`${state.page} de ${pages}`;$('#result-range').textContent=result.total ? `Mostrando ${(state.page-1)*10+1}–${Math.min(state.page*10,result.total)} de ${result.total} pacientes` : '0 pacientes';$('#previous').disabled=state.page<=1;$('#next').disabled=state.page>=pages;
  } catch(error) { if(request!==state.request || !$('#list-error')) return; $('#empty').hidden=true;$('#list-error').hidden=false;$('#list-error').textContent=error.message; }
}
async function openPatient(id, readOnly=false) {
  const form=$('#patient-form'); patientLookup.reset();form.reset();form.dataset.mode=id?'edit':'create';$('.error-message',form).hidden=true;
  $('#dialog-title').textContent=id ? readOnly?'Datos del paciente':'Editar paciente' : 'Nuevo paciente';
  $('#save-patient').hidden=readOnly;
  form.querySelectorAll('input,select').forEach(input=>input.disabled=readOnly);
  if(id) {
    try { const data=await api('/pacientes/'+id);for(const input of form.querySelectorAll('[name]')) input.value=data[input.name] || ''; }
    catch(error) { toast(error.message);return; }
  }
  clearFieldErrors(form);
  form.querySelectorAll('input').forEach(input=>input.setCustomValidity(''));
  form.elements.namedItem('tipoDocumento').dispatchEvent(new Event('change'));
  form.onsubmit=async event=>{
    event.preventDefault();if(!patientLookup.canSave()) return;const btn=$('#save-patient');btn.disabled=true;$('.error-message',form).hidden=true;
    try { await api('/pacientes'+(id?'/'+id:''),{method:id?'PUT':'POST',body:JSON.stringify({...formData(form),sexo:form.elements.namedItem('sexo').value})});$('#patient-dialog').close();toast(id?'Datos actualizados.':'Paciente registrado.');loadPatients(); }
    catch(error) { errorBox(form,error); } finally {btn.disabled=false;}
  };
  $('#patient-dialog').showModal();
}
function changeState(patient) {
  $('#confirm-message').textContent=`¿Deseas ${patient.activo?'desactivar':'activar'} el perfil de paciente de ${patient.nombres} ${patient.apellidos}? ${patient.activo?'Sus datos e historial se conservarán.':''}`;
  $('#confirm-error').hidden=true;
  $('#confirm-state').onclick=async()=>{
    const btn=$('#confirm-state');btn.disabled=true;
    try { await api(`/pacientes/${patient.idPaciente}/estado`,{method:'PATCH',body:JSON.stringify({activo:!patient.activo})});$('#confirm-dialog').close();toast('Estado actualizado.');loadPatients(); }
    catch(error) { $('#confirm-error').textContent=error.message;$('#confirm-error').hidden=false; }
    finally {btn.disabled=false;}
  };
  $('#confirm-dialog').showModal();
}
async function route() {
  try {
    const status=await api('/auth/status');state.bootstrap=status.necesitaAdministrador;
    if(!state.user) { try { state.user=await api('/auth/session'); } catch(error) { if(error.status!==401) throw error; } }
    const target=state.user?'#/pacientes':state.bootstrap?'#/registro':location.hash==='#/registro'?'#/registro':'#/login';
    if(location.hash!==target) { location.hash=target; return; }
    if(state.user) shell(); else authView(target==='#/registro');
  } catch(error) {
    root.innerHTML='<main class="loading-screen"><div class="brand"><img src="/assets/logo.svg" alt="">MediLab</div><p id="connection-error" class="error-message"></p><button class="btn btn-primary" id="retry">Volver a intentar</button></main>';
    $('#connection-error').textContent=error.message;$('#retry').onclick=route;
  }
}
window.addEventListener('hashchange',route);
route();
