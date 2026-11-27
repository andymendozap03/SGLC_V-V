import { errorCedula, errorContrasena, seguridadContrasena } from './validation.js';
const raiz = document.querySelector('#app');
const estadoAplicacion = { usuario: null, requiereAdministrador: false, pagina: 1, busqueda: '', estado: 'todos', solicitud: 0 };
const seleccionar = (selector, contenedor = document) => contenedor.querySelector(selector);
const marca = '<div class="brand"><img src="/assets/logo.svg" alt=""><span>SGLC<span class="text-brand">.</span></span></div>';
let temporizadorAviso;
let consultaPersona;
function mostrarAviso(mensaje) { const elemento = seleccionar('#toast'); elemento.textContent = mensaje; elemento.hidden = false; clearTimeout(temporizadorAviso); temporizadorAviso = setTimeout(() => { elemento.hidden = true; }, 4500); }
async function consultarApi(rutaDestino, opciones = {}) {
  let respuesta;
  try { respuesta = await fetch('/api' + rutaDestino, { ...opciones, headers: { 'Content-Type': 'application/json', ...opciones.headers } }); }
  catch { throw new Error('No se pudo conectar con el servidor. Comprueba que SGLC esté iniciado.'); }
  const resultado = await respuesta.json();
  if (!respuesta.ok) {
    if (respuesta.status === 401 && estadoAplicacion.usuario) { estadoAplicacion.usuario = null; location.hash = '#/login'; }
    const error = new Error(resultado.errors?.map(elemento => elemento.message).join(' · ') || resultado.message || 'No se pudo completar la operación.');
    error.estadoHttp = respuesta.status;
    error.campos = resultado.errors || [];
    throw error;
  }
  return resultado;
}
const tienePermiso = (accion, todos = false) => estadoAplicacion.usuario?.permisos.some(permiso => permiso.modulo === 'pacientes' && permiso.accion === accion && (!todos || permiso.alcance === 'todos'));
const campo = (nombre, etiqueta, tipo = 'text', atributosAdicionales = '') => `<label class="field">${etiqueta}<input name="${nombre}" type="${tipo}" ${atributosAdicionales}></label>`;
function camposPersona() {
  return `<label class="field">Tipo de documento *<select name="tipoDocumento" required><option value="cedula">Cédula</option><option value="pasaporte">Pasaporte</option><option value="otro">Otro</option></select></label>
  ${campo('numeroDocumento','Número de documento *','text','required maxlength="25" autocomplete="off"')}
  ${campo('nombres','Nombres *','text','required maxlength="150" autocomplete="given-name"')}
  ${campo('apellidos','Apellidos *','text','required maxlength="150" autocomplete="family-name"')}
  ${campo('fechaNacimiento','Fecha de nacimiento *','date','required min="1900-01-01" max="'+new Date().toISOString().slice(0,10)+'" autocomplete="bday"')}
  <label class="field">Sexo *<select name="sexo" required><option value="">Seleccionar</option><option value="femenino">Femenino</option><option value="masculino">Masculino</option><option value="intersexual">Intersexual</option><option value="no_informado">No informado</option></select></label>
  ${campo('telefono','Teléfono','tel','maxlength="25" autocomplete="tel"')}
  ${campo('correo','Correo electrónico','email','maxlength="254" autocomplete="email"')}
  <label class="field full">Dirección<input name="direccion" maxlength="250" autocomplete="street-address"></label>`;
}
const iconoOjo = (visible = false) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${visible ? '<path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A11 11 0 0 1 12 5c7 0 10 7 10 7a17 17 0 0 1-3.1 4.1M6.5 6.5A18 18 0 0 0 2 12s3 7 10 7a11 11 0 0 0 5.5-1.5"/>' : '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>'}</svg>`;
const botonOjo = () => `<button type="button" class="password-toggle" aria-label="Mostrar contraseña" title="Mostrar contraseña" aria-pressed="false">${iconoOjo()}</button>`;
function campoContrasena(nombre, etiqueta) {
  return `<label class="field">${etiqueta}<span class="password-wrap"><input name="${nombre}" type="password" required autocomplete="new-password">${botonOjo()}</span><small id="hint-${nombre}" class="field-hint" aria-live="polite"></small></label>`;
}
function configurarVisibilidadContrasena(contenedor) {
  contenedor.querySelectorAll('.password-toggle').forEach(boton => boton.addEventListener('click', () => {
    const entrada = boton.previousElementSibling; entrada.type = entrada.type === 'password' ? 'text' : 'password';
    const visible = entrada.type === 'text';
    boton.innerHTML = iconoOjo(visible); boton.setAttribute('aria-label', visible ? 'Ocultar contraseña' : 'Mostrar contraseña'); boton.title=boton.getAttribute('aria-label'); boton.setAttribute('aria-pressed',String(visible));
  }));
}
function limpiarErroresCampos(formulario) {
  formulario.querySelectorAll('[aria-invalid]').forEach(entrada => entrada.removeAttribute('aria-invalid'));
  formulario.querySelectorAll('.server-field-error').forEach(elemento => elemento.remove());
}
function mostrarErrores(formulario, error) {
  limpiarErroresCampos(formulario);
  const elemento = seleccionar('.error-message', formulario); elemento.textContent = error.message; elemento.hidden = false;
  for (const incidencia of error.campos || []) {
    const entrada = formulario.elements.namedItem(incidencia.field);
    if (!entrada || !entrada.closest) continue;
    entrada.setAttribute('aria-invalid', 'true');
    const indicacion = document.createElement('small'); indicacion.className = 'server-field-error'; indicacion.textContent = incidencia.message;
    entrada.closest('.field').append(indicacion);
  }
}
function configurarValidacion(formulario, registro = false) {
  const numero = formulario.elements.namedItem('numeroDocumento');
  const tipo = formulario.elements.namedItem('tipoDocumento');
  const contrasenaIngresada = registro ? formulario.elements.namedItem('contrasena') : null;
  const esConfirmacion = registro ? formulario.elements.namedItem('confirmarContrasena') : null;
  const nombreUsuario = registro ? formulario.elements.namedItem('nombreUsuario') : null;
  if (numero) {
    const indicacion = document.createElement('small'); indicacion.id='hint-documento';indicacion.className='field-hint';indicacion.setAttribute('aria-live','polite');numero.closest('.field').append(indicacion);numero.setAttribute('aria-describedby',indicacion.id);
    const actualizarDocumento = (mostrar = false) => {
      const cedula = tipo.value === 'cedula'; numero.maxLength=cedula?10:25;numero.inputMode=cedula?'numeric':'text';
      // No se recorta el valor al cambiar de tipo: un dato invalido se explica, no se altera.
      const mensaje = cedula && numero.value.trim() ? errorCedula(numero.value.trim()) : '';
      numero.setCustomValidity(mensaje);
      indicacion.textContent=mostrar && mensaje ? mensaje : cedula ? 'Cédula ecuatoriana: 10 dígitos, incluido el verificador.' : 'Escribe el número de tu documento.';
      indicacion.classList.toggle('invalid-hint', Boolean(mostrar && mensaje));
    };
    numero.addEventListener('input',()=>actualizarDocumento(false));numero.addEventListener('blur',()=>actualizarDocumento(true));tipo.addEventListener('change',()=>actualizarDocumento(true));actualizarDocumento();
  }
  if (nombreUsuario) {
    const actualizarNombreUsuario = () => nombreUsuario.setCustomValidity(nombreUsuario.value && !/^[a-zA-Z0-9._-]{3,50}$/.test(nombreUsuario.value) ? 'El nombre de usuario debe tener entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo; sin espacios.' : '');
    nombreUsuario.addEventListener('input',actualizarNombreUsuario);
  }
  if (contrasenaIngresada) {
    const actualizarContrasenas = () => {
      const mensaje = errorContrasena(contrasenaIngresada.value); contrasenaIngresada.setCustomValidity(mensaje);
      const indicacion = seleccionar('#hint-contrasena',formulario);indicacion.textContent=contrasenaIngresada.value ? mensaje || 'La contraseña cumple los requisitos.' : 'Mínimo 10 caracteres. Se permiten espacios, tildes y símbolos; no es obligatorio combinarlos.';
      indicacion.classList.toggle('invalid-hint',Boolean(contrasenaIngresada.value && mensaje));contrasenaIngresada.setAttribute('aria-describedby',indicacion.id);
      const seguridad=seguridadContrasena(contrasenaIngresada.value); const medidor=seleccionar('#password-strength',formulario);
      medidor.dataset.nivel=seguridad.nivel;medidor.setAttribute('aria-valuenow',seguridad.nivel);medidor.setAttribute('aria-valuetext',seguridad.etiqueta);
      seleccionar('#strength-label',formulario).textContent=seguridad.etiqueta;
      seleccionar('#password-length-rule',formulario).classList.toggle('met',Array.from(contrasenaIngresada.value).length>=10);
      seleccionar('#password-bytes-rule',formulario).classList.toggle('met',Boolean(contrasenaIngresada.value)&&new TextEncoder().encode(contrasenaIngresada.value).length<=72);
      const noCoinciden=esConfirmacion.value && esConfirmacion.value!==contrasenaIngresada.value;esConfirmacion.setCustomValidity(noCoinciden?'Las contraseñas no coinciden. Vuelve a escribir la misma contraseña.':'');
      const confirmacion=seleccionar('#hint-confirmarContrasena',formulario);confirmacion.textContent=esConfirmacion.value ? noCoinciden?'Las contraseñas no coinciden.':'Las contraseñas coinciden.':'';confirmacion.classList.toggle('invalid-hint',Boolean(noCoinciden));esConfirmacion.setAttribute('aria-describedby',confirmacion.id);
    };
    contrasenaIngresada.addEventListener('input',actualizarContrasenas);esConfirmacion.addEventListener('input',actualizarContrasenas);actualizarContrasenas();
  }
  formulario.addEventListener('input',()=>{ limpiarErroresCampos(formulario);seleccionar('.error-message',formulario).hidden=true; });
}
function datosFormulario(formulario) { return Object.fromEntries(new FormData(formulario)); }
function configurarBusquedaPersona(formulario) {
  const numero=formulario.elements.namedItem('numeroDocumento');const tipo=formulario.elements.namedItem('tipoDocumento');
  const nombresCampos=['nombres','apellidos','fechaNacimiento','sexo','telefono','correo','direccion'];
  const aviso=document.createElement('div');aviso.id='persona-lookup';aviso.className='lookup-notice';aviso.setAttribute('role','status');aviso.hidden=true;formulario.prepend(aviso);
  let temporizador,controlador,secuencia=0,personaVinculada=null,valoresVinculados={},ultimaClave='',ocupado=false,fallo=false;
  const botonGuardar=()=>seleccionar('#save-patient');
  const estaBloqueado=()=>ocupado||fallo||Boolean(personaVinculada?.idPaciente);
  function desbloquear(limpiar=false) {
    for(const nombre of nombresCampos) { const entrada=formulario.elements.namedItem(nombre);if(limpiar&&personaVinculada&&entrada.value===valoresVinculados[nombre]) entrada.value='';entrada.readOnly=false;if(entrada.tagName==='SELECT') entrada.disabled=false; }
    personaVinculada=null;valoresVinculados={};
  }
  function cancelar() { clearTimeout(temporizador);controlador?.abort();secuencia++;ocupado=false; }
  function restablecer() { cancelar();desbloquear();fallo=false;ultimaClave='';aviso.hidden=true;botonGuardar().disabled=false; }
  function mostrar(mensaje,clase='info') { aviso.replaceChildren(document.createTextNode(mensaje));aviso.dataset.kind=clase;aviso.hidden=false; }
  async function buscarPersona(clave,solicitud) {
    controlador=new AbortController();
    try {
      const resultado=await consultarApi('/personas/por-documento?'+new URLSearchParams({tipoDocumento:tipo.value,numeroDocumento:numero.value.trim()}),{signal:controlador.signal});
      if(solicitud!==secuencia||!seleccionar('#patient-dialog')?.open||!raiz.contains(formulario)) return;
      ultimaClave=clave;ocupado=false;fallo=false;
      if(resultado.persona) {
        personaVinculada=resultado.persona;
        for(const nombre of nombresCampos) { const entrada=formulario.elements.namedItem(nombre);entrada.value=personaVinculada[nombre]||'';valoresVinculados[nombre]=entrada.value;if(entrada.tagName==='SELECT') entrada.disabled=true;else entrada.readOnly=true; }
        mostrar(personaVinculada.idPaciente ? 'Esta persona ya está registrada como paciente. Cierra este formulario y utiliza Editar en el directorio para actualizarla.' : 'Persona encontrada. Sus datos se completaron automáticamente; al guardar se agregará su perfil de paciente sin duplicar la persona. Podrás actualizar los datos desde Editar.',personaVinculada.idPaciente?'warning':'success');
      } else { mostrar('No existe una persona con esta cédula. Completa los datos para registrarla.'); }
      botonGuardar().disabled=estaBloqueado();
    } catch(error) {
      if(solicitud!==secuencia||controlador.signal.aborted||!raiz.contains(formulario)) return;
      ocupado=false;fallo=true;botonGuardar().disabled=true;mostrar('No se pudo consultar la cédula. '+error.message,'warning');
      const reintentar=document.createElement('button');reintentar.type='button';reintentar.className='btn btn-link';reintentar.textContent='Reintentar búsqueda';reintentar.onclick=()=>programarBusqueda(true);aviso.append(reintentar);
    }
  }
  function programarBusqueda(inmediato=false) {
    if(formulario.dataset.mode!=='create') return;
    const clave=tipo.value+':'+numero.value.trim();
    if(clave===ultimaClave&&!fallo) return;
    ultimaClave='';
    cancelar();desbloquear(true);fallo=false;aviso.hidden=true;
    if(tipo.value!=='cedula'||errorCedula(numero.value.trim())) { ultimaClave='';botonGuardar().disabled=false;return; }
    ocupado=true;botonGuardar().disabled=true;mostrar('Buscando persona por cédula…');const solicitud=secuencia;
    if(inmediato) buscarPersona(clave,solicitud);else temporizador=setTimeout(()=>buscarPersona(clave,solicitud),350);
  }
  numero.addEventListener('input',()=>programarBusqueda());numero.addEventListener('blur',()=>programarBusqueda(true));tipo.addEventListener('change',()=>programarBusqueda());
  seleccionar('#patient-dialog').addEventListener('close',cancelar);
  return {restablecer,puedeGuardar:()=>formulario.dataset.mode!=='create'||!estaBloqueado()};
}
function mostrarAcceso(registrar) {
  const inicial = registrar && estadoAplicacion.requiereAdministrador;
  raiz.innerHTML = `<main class="auth-layout">
  <aside class="auth-story">${marca}<div><div class="story-symbol" aria-hidden="true">✳</div><div class="eyebrow">LABORATORIO CLÍNICO</div><h1>El cuidado empieza<br>con una buena<br><span>conexión.</span></h1><p>Pacientes, información y atención en un mismo lugar. Más orden para tu laboratorio, más tiempo para las personas.</p></div><div class="story-footer">SGLC · Gestión de laboratorio clínico</div></aside>
  <section class="auth-panel"><div class="auth-card ${registrar ? '' : 'narrow'}"><div class="eyebrow text-brand">${inicial ? 'BIENVENIDO A MEDILAB' : registrar ? 'TU ESPACIO DE SALUD' : 'QUÉ BUENO TENERTE AQUÍ'}</div><h2>${inicial ? 'Configura tu laboratorio' : registrar ? 'Crea tu cuenta' : 'Inicia sesión'}</h2><p class="auth-intro">${inicial ? 'Registra la primera cuenta para comenzar a trabajar.' : registrar ? 'Regístrate como paciente y mantén tus datos actualizados.' : 'Ingresa tus credenciales para acceder a tu espacio.'}</p>
  ${inicial ? '<div class="notice"><strong>Primera cuenta · Administrador</strong><br>Esta cuenta tendrá los permisos iniciales de administración del laboratorio.</div>' : ''}
  <form id="auth-form"><div class="form-grid">${registrar ? camposPersona() : ''}
  <label class="field full">Nombre de usuario *<input name="nombreUsuario" required minlength="3" maxlength="50" autocomplete="username" placeholder="${registrar ? 'Elige tu nombre de usuario' : 'Tu nombre de usuario'}">${registrar ? '<small class="field-hint">Entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo. Sin espacios.</small>' : ''}</label>
  ${registrar ? campoContrasena('contrasena','Contraseña *') + campoContrasena('confirmarContrasena','Confirmar contraseña *') : `<label class="field full">Contraseña *<span class="password-wrap"><input name="contrasena" type="password" required autocomplete="current-password" placeholder="Tu contraseña">${botonOjo()}</span></label>`}
  ${registrar ? `<section class="password-policy full" aria-label="Política de contraseña"><div class="strength-heading"><strong>Seguridad estimada</strong><span id="strength-label">Sin evaluar</span></div><div id="password-strength" class="strength-meter" data-nivel="0" role="meter" aria-label="Nivel de seguridad estimado de la contraseña" aria-valuemin="0" aria-valuemax="4" aria-valuenow="0" aria-valuetext="Sin evaluar"><i></i><i></i><i></i><i></i></div><ul class="password-rules"><li id="password-length-rule">Al menos 10 caracteres.</li><li id="password-bytes-rule">Máximo 72 bytes; las tildes y emojis ocupan más de un byte.</li></ul><p><strong>Caracteres permitidos:</strong> letras mayúsculas y minúsculas (incluidas ñ y tildes), números, espacios y símbolos como <code>! @ # $ % &amp; * ? . _ - +</code>.</p><p>No es obligatorio combinarlos. Para mayor seguridad, usa una frase larga y evita secuencias o repeticiones. El nivel es orientativo; las dos reglas anteriores son los requisitos.</p></section>` : ''}
  </div>${registrar ? '<p class="text-xs muted mt-3">Las contraseñas deben coincidir exactamente, incluidos los espacios. Los campos con * son obligatorios.</p>' : ''}<div class="error-message" role="alert" hidden></div><button class="btn btn-primary w-full mt-6" type="submit">${inicial ? 'Crear cuenta de administrador' : registrar ? 'Crear mi cuenta' : 'Entrar a SGLC'} <span aria-hidden="true">→</span></button></form>
  ${inicial ? '' : `<p class="auth-switch">${registrar ? '¿Ya tienes una cuenta? <a href="#/login">Inicia sesión</a>' : '¿Eres paciente y aún no tienes cuenta? <a href="#/registro">Regístrate</a>'}</p>`}</div></section></main>`;
  const formulario = seleccionar('#auth-form'); configurarVisibilidadContrasena(formulario); configurarValidacion(formulario,registrar);
  formulario.addEventListener('submit', async evento => {
    evento.preventDefault(); const boton = seleccionar('button[type=submit]', formulario); boton.disabled = true; seleccionar('.error-message',formulario).hidden = true;
    try {
      await consultarApi(registrar ? '/auth/register' : '/auth/login', { method:'POST', body:JSON.stringify(datosFormulario(formulario)) });
      estadoAplicacion.usuario = await consultarApi('/auth/session'); estadoAplicacion.requiereAdministrador = false; estadoAplicacion.busqueda = ''; estadoAplicacion.pagina = 1;
      location.hash = '#/pacientes';
      mostrarAviso(registrar ? 'Tu cuenta está lista. Bienvenido a SGLC.' : 'Bienvenido de nuevo.');
    } catch (error) { mostrarErrores(formulario,error); }
    finally { boton.disabled = false; }
  });
}
function mostrarPanel() {
  const todos = tienePermiso('consultar',true);
  raiz.innerHTML = `<div class="shell"><aside class="sidebar">${marca}<nav aria-label="Menú principal"><p class="nav-label">ESPACIO DE TRABAJO</p><button class="nav-item" aria-current="page"><span class="nav-icon" aria-hidden="true">♧</span>${todos ? 'Pacientes' : 'Mi perfil'}</button></nav><div class="sidebar-bottom"><div class="side-note"><strong>La atención empieza aquí.</strong>Información organizada para acompañar mejor a cada paciente.</div><button class="btn btn-secondary w-full" id="logout">Cerrar sesión <span aria-hidden="true">↗</span></button></div></aside>
  <div><header class="topbar"><div class="breadcrumb">Mi espacio <span class="mx-2">/</span> <strong>${todos ? 'Pacientes' : 'Mi perfil'}</strong></div><div class="user-profile"><div class="avatar" id="initials"></div><div><strong id="display-name"></strong><small id="display-role"></small></div></div></header>
  <main class="content"><div class="page-heading"><div><h1>${todos ? 'Pacientes' : 'Mi perfil de paciente'}</h1><p>${todos ? 'Cada paciente, una atención más cercana.' : 'Consulta y mantén actualizada tu información personal.'}</p></div>${tienePermiso('crear',true) ? '<button class="btn btn-primary" id="new-patient"><span aria-hidden="true">＋</span> Nuevo paciente</button>' : ''}</div>
  <div class="overview"><section class="welcome"><div class="eyebrow text-brand">CUIDAMOS CADA DETALLE</div><h2>${todos ? 'Personas primero. Siempre.' : 'Tu información, a tu alcance.'}</h2><p>${todos ? 'Organiza los datos de tus pacientes y mantén su información al día, desde un solo lugar.' : 'Revisa tus datos de identificación y contacto para que podamos brindarte una mejor atención.'}</p></section><section class="stat-card"><div class="eyebrow muted">${todos ? 'PACIENTES EN LA VISTA' : 'MI ESPACIO'}</div><div class="number" id="total-count">—</div><p>${todos ? 'Registros según tu búsqueda actual' : 'Perfil personal de paciente'}</p></section></div>
  <section class="panel"><div class="panel-title">${todos ? 'Directorio de pacientes' : 'Mis datos personales'}<span class="count-badge" id="table-count">—</span></div>
  <form class="filters" id="search-form" role="search"><label class="sr-only" for="patient-search">Buscar pacientes</label><input class="search-input" type="search" id="patient-search" name="q" placeholder="Buscar por nombre, apellido o documento" maxlength="100"><label class="sr-only" for="filter-state">Estado</label><select id="filter-state"><option value="todos">Todos los estados</option><option value="activos">Activos</option><option value="inactivos">Inactivos</option></select><button class="btn btn-secondary" type="submit">Buscar</button></form>
  <div id="list-error" class="error-message mx-6" role="alert" hidden></div><div class="table-scroll"><table><thead><tr><th>Paciente</th><th>Documento</th><th>Contacto</th><th>Estado</th><th>Acciones</th></tr></thead><tbody id="patient-rows"></tbody></table></div><div id="empty" class="empty" hidden></div>
  <footer class="table-footer"><span id="result-range"></span><div class="pagination"><button class="btn btn-secondary" id="previous" aria-label="Página anterior">←</button><span id="page-label"></span><button class="btn btn-secondary" id="next" aria-label="Página siguiente">→</button></div></footer></section><div class="footnote"><span>SGLC · Laboratorio clínico</span><span>La información de tus pacientes, en buenas manos.</span></div></main></div></div>
  <dialog id="patient-dialog" aria-labelledby="dialog-title"><div class="dialog-header"><h2 id="dialog-title"></h2><button class="btn btn-link" id="close-dialog" aria-label="Cerrar">✕</button></div><div class="dialog-body"><p class="detail-note">Los campos con * son obligatorios. Los datos de identificación se comparten con los demás perfiles de esta persona.</p><form id="patient-form"><div class="form-grid">${camposPersona()}</div><div class="error-message" role="alert" hidden></div><div class="form-footer"><button type="button" class="btn btn-secondary" id="cancel-dialog">Cerrar</button><button type="submit" class="btn btn-primary" id="save-patient">Guardar paciente</button></div></form></div></dialog>
  <dialog id="confirm-dialog" aria-labelledby="confirm-title"><div class="dialog-header"><h2 id="confirm-title">Cambiar estado del paciente</h2></div><div class="dialog-body"><p id="confirm-message" class="text-sm leading-6"></p><div id="confirm-error" class="error-message" role="alert" hidden></div><div class="form-footer"><button class="btn btn-secondary" id="cancel-state">Cancelar</button><button class="btn btn-primary" id="confirm-state">Confirmar cambio</button></div></div></dialog>`;
  seleccionar('#display-name').textContent = `${estadoAplicacion.usuario.nombres} ${estadoAplicacion.usuario.apellidos}`;
  seleccionar('#initials').textContent = (estadoAplicacion.usuario.nombres[0] + estadoAplicacion.usuario.apellidos[0]).toUpperCase();
  seleccionar('#display-role').textContent = estadoAplicacion.usuario.roles.join(' · ') || 'Sin rol asignado';
  seleccionar('#patient-search').value = estadoAplicacion.busqueda; seleccionar('#filter-state').value = estadoAplicacion.estado;
  seleccionar('#logout').addEventListener('click', async () => {
    try { await consultarApi('/auth/logout',{method:'POST',body:'{}'}); estadoAplicacion.usuario = null; location.hash = '#/login'; }
    catch(error) { mostrarAviso(error.message); }
  });
  seleccionar('#new-patient')?.addEventListener('click', () => abrirPaciente());
  configurarValidacion(seleccionar('#patient-form'));
  consultaPersona=configurarBusquedaPersona(seleccionar('#patient-form'));
  seleccionar('#search-form').addEventListener('submit', evento => { evento.preventDefault(); estadoAplicacion.busqueda = seleccionar('#patient-search').value.trim(); estadoAplicacion.estado = seleccionar('#filter-state').value; estadoAplicacion.pagina=1; cargarPacientes(); });
  seleccionar('#filter-state').addEventListener('change', () => seleccionar('#search-form').requestSubmit());
  seleccionar('#previous').addEventListener('click', () => { estadoAplicacion.pagina--; cargarPacientes(); });
  seleccionar('#next').addEventListener('click', () => { estadoAplicacion.pagina++; cargarPacientes(); });
  seleccionar('#close-dialog').addEventListener('click', () => seleccionar('#patient-dialog').close());
  seleccionar('#cancel-dialog').addEventListener('click', () => seleccionar('#patient-dialog').close());
  seleccionar('#cancel-state').addEventListener('click', () => seleccionar('#confirm-dialog').close());
  cargarPacientes();
}
function celda(fila, texto, etiquetaHtml = 'td') { const elemento = document.createElement(etiquetaHtml); elemento.textContent = texto; fila.append(elemento); return elemento; }
function crearFilaPaciente(paciente) {
      const fila = document.createElement('tr'); const nombre = celda(fila,''); const nombreDestacado = document.createElement('strong');nombreDestacado.textContent=`${paciente.nombres} ${paciente.apellidos}`;const detalle = document.createElement('small');detalle.textContent='Paciente #'+String(paciente.idPaciente).padStart(4,'0'); nombre.append(nombreDestacado,detalle);
      celda(fila,paciente.numeroDocumento); const contacto=celda(fila,'');const telefono=document.createElement('div');telefono.textContent=paciente.telefono || 'Sin teléfono';const correo=document.createElement('small');correo.textContent=paciente.correo || 'Sin correo';contacto.append(telefono,correo);
      const codigoEstado=celda(fila,''); const distintivo=document.createElement('span');distintivo.className='status'+(paciente.activo?'':' off');distintivo.textContent=paciente.activo?'Activo':'Inactivo';codigoEstado.append(distintivo);
      const acciones=celda(fila,''); const grupo=document.createElement('div');grupo.className='row-actions';acciones.append(grupo);
      const propio=paciente.idPersona===estadoAplicacion.usuario.idPersona;
      const editable=tienePermiso('editar',true)||(tienePermiso('editar')&&propio);
      const vista=document.createElement('button');vista.className='btn btn-link';vista.textContent=editable?'Editar':'Ver datos';vista.setAttribute('aria-label',`${vista.textContent} de ${paciente.nombres} ${paciente.apellidos}`);vista.addEventListener('click',()=>abrirPaciente(paciente.idPaciente, !editable));grupo.append(vista);
      if(tienePermiso('activar',true)) { const alternar=document.createElement('button');alternar.className='btn btn-link muted';alternar.textContent=paciente.activo?'Desactivar':'Activar';alternar.addEventListener('click',()=>cambiarEstado(paciente));grupo.append(alternar); }
      return fila;
}
function mostrarListaVacia(resultado) {
    if(!resultado.items.length) { const encabezado = document.createElement('strong');encabezado.textContent=estadoAplicacion.busqueda || estadoAplicacion.estado!=='todos' ? 'No encontramos coincidencias' : 'Todavía no hay pacientes'; seleccionar('#empty').append(encabezado,document.createTextNode(tienePermiso('crear',true) ? 'Registra un nuevo paciente para comenzar, o ajusta tu búsqueda.' : 'No hay un perfil de paciente disponible para esta cuenta.')); }
}
async function cargarPacientes() {
  const solicitud = ++estadoAplicacion.solicitud;
  seleccionar('#previous').disabled = true; seleccionar('#next').disabled = true;
  seleccionar('#list-error').hidden = true; seleccionar('#patient-rows').replaceChildren(); seleccionar('#empty').hidden=false; seleccionar('#empty').textContent='Cargando pacientes…';
  if (!tienePermiso('consultar')) { seleccionar('#empty').textContent='Tu cuenta aún no tiene permiso para consultar pacientes. Contacta al administrador.'; seleccionar('#total-count').textContent='—'; return; }
  try {
    const resultado = await consultarApi('/pacientes?' + new URLSearchParams({ q:estadoAplicacion.busqueda,page:estadoAplicacion.pagina,estado:estadoAplicacion.estado }));
    if(solicitud!==estadoAplicacion.solicitud || !seleccionar('#patient-rows')) return;
    if (resultado.total > 0 && resultado.items.length === 0 && estadoAplicacion.pagina > 1) { estadoAplicacion.pagina--; return cargarPacientes(); }
    seleccionar('#total-count').textContent = resultado.total; seleccionar('#table-count').textContent=resultado.total;
    seleccionar('#empty').hidden = resultado.items.length>0;
    seleccionar('#empty').replaceChildren();
    mostrarListaVacia(resultado);
    for (const paciente of resultado.items) seleccionar('#patient-rows').append(crearFilaPaciente(paciente));
    const paginas=Math.max(1,Math.ceil(resultado.total/10)); seleccionar('#page-label').textContent=`${estadoAplicacion.pagina} de ${paginas}`;seleccionar('#result-range').textContent=resultado.total ? `Mostrando ${(estadoAplicacion.pagina-1)*10+1}–${Math.min(estadoAplicacion.pagina*10,resultado.total)} de ${resultado.total} pacientes` : '0 pacientes';seleccionar('#previous').disabled=estadoAplicacion.pagina<=1;seleccionar('#next').disabled=estadoAplicacion.pagina>=paginas;
  } catch(error) { if(solicitud!==estadoAplicacion.solicitud || !seleccionar('#list-error')) return; seleccionar('#empty').hidden=true;seleccionar('#list-error').hidden=false;seleccionar('#list-error').textContent=error.message; }
}
async function abrirPaciente(identificador, soloLectura=false) {
  const formulario=seleccionar('#patient-form'); consultaPersona.restablecer();formulario.reset();formulario.dataset.mode=identificador?'edit':'create';seleccionar('.error-message',formulario).hidden=true;
  seleccionar('#dialog-title').textContent=identificador ? soloLectura?'Datos del paciente':'Editar paciente' : 'Nuevo paciente';
  seleccionar('#save-patient').hidden=soloLectura;
  formulario.querySelectorAll('input,select').forEach(entrada=>entrada.disabled=soloLectura);
  if(identificador) {
    try { const datos=await consultarApi('/pacientes/'+identificador);for(const entrada of formulario.querySelectorAll('[name]')) entrada.value=datos[entrada.name] || ''; }
    catch(error) { mostrarAviso(error.message);return; }
  }
  limpiarErroresCampos(formulario);
  formulario.querySelectorAll('input').forEach(entrada=>entrada.setCustomValidity(''));
  formulario.elements.namedItem('tipoDocumento').dispatchEvent(new Event('change'));
  formulario.onsubmit=async evento=>{
    evento.preventDefault();if(!consultaPersona.puedeGuardar()) return;const boton=seleccionar('#save-patient');boton.disabled=true;seleccionar('.error-message',formulario).hidden=true;
    try { await consultarApi('/pacientes'+(identificador?'/'+identificador:''),{method:identificador?'PUT':'POST',body:JSON.stringify({...datosFormulario(formulario),sexo:formulario.elements.namedItem('sexo').value})});seleccionar('#patient-dialog').close();mostrarAviso(identificador?'Datos actualizados.':'Paciente registrado.');cargarPacientes(); }
    catch(error) { mostrarErrores(formulario,error); } finally {boton.disabled=false;}
  };
  seleccionar('#patient-dialog').showModal();
}
function cambiarEstado(paciente) {
  seleccionar('#confirm-message').textContent=`¿Deseas ${paciente.activo?'desactivar':'activar'} el perfil de paciente de ${paciente.nombres} ${paciente.apellidos}? ${paciente.activo?'Sus datos e historial se conservarán.':''}`;
  seleccionar('#confirm-error').hidden=true;
  seleccionar('#confirm-state').onclick=async()=>{
    const boton=seleccionar('#confirm-state');boton.disabled=true;
    try { await consultarApi(`/pacientes/${paciente.idPaciente}/estado`,{method:'PATCH',body:JSON.stringify({activo:!paciente.activo})});seleccionar('#confirm-dialog').close();mostrarAviso('Estado actualizado.');cargarPacientes(); }
    catch(error) { seleccionar('#confirm-error').textContent=error.message;seleccionar('#confirm-error').hidden=false; }
    finally {boton.disabled=false;}
  };
  seleccionar('#confirm-dialog').showModal();
}
async function mostrarRuta() {
  try {
    const codigoEstado=await consultarApi('/auth/status');estadoAplicacion.requiereAdministrador=codigoEstado.necesitaAdministrador;
    if(!estadoAplicacion.usuario) { try { estadoAplicacion.usuario=await consultarApi('/auth/session'); } catch(error) { if(error.estadoHttp!==401) throw error; } }
    const destino=estadoAplicacion.usuario?'#/pacientes':estadoAplicacion.requiereAdministrador?'#/registro':location.hash==='#/registro'?'#/registro':'#/login';
    if(location.hash!==destino) { location.hash=destino; return; }
    if(estadoAplicacion.usuario) mostrarPanel(); else mostrarAcceso(destino==='#/registro');
  } catch(error) {
    raiz.innerHTML='<main class="loading-screen"><div class="brand"><img src="/assets/logo.svg" alt="">SGLC</div><p id="connection-error" class="error-message"></p><button class="btn btn-primary" id="retry">Volver a intentar</button></main>';
    seleccionar('#connection-error').textContent=error.message;seleccionar('#retry').onclick=mostrarRuta;
  }
}
window.addEventListener('hashchange',mostrarRuta);
mostrarRuta();
