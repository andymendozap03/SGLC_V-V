import {escapar as e,icono} from './interfaz.js';

const modulos={pacientes:['Pacientes','Users'],medicos:['Médicos','Stethoscope'],examenes:['Exámenes','Flask'],usuarios:['Usuarios','Settings']};
export async function mostrarDashboard(h){
  const resultado=await h.api('/dashboard');if(!h.vigente())return;
  const paciente=h.estado.usuario.perfilActivo==='paciente';
  const fecha=valor=>new Intl.DateTimeFormat('es-EC',{dateStyle:'short',timeStyle:'short'}).format(new Date(valor));
  const actividad=resultado.actividad.map(a=>`<tr><td>${e(fecha(a.fecha))}</td><td>${e({crear:'Registro',editar:'Actualización',estado:'Cambio de estado'}[a.accion]||a.accion)}</td><td>${e(modulos[a.entidad]?.[0]||a.entidad)}</td></tr>`).join('');
  const cifras=resultado.cifras.map(c=>{
    const titulo=c.nombre||modulos[c.codigo]?.[0]||c.codigo,simbolo=c.icono||modulos[c.codigo]?.[1]||'File';
    const contenido=`<div class="metric-label">${icono(simbolo)}<span>${e(titulo)}</span></div><strong>${e(c.total)}</strong>${c.activos!==undefined?`<small>${e(c.activos)} activos</small>`:''}`;
    return modulos[c.codigo]&&!paciente?`<a class="dashboard-metric" href="#/${c.codigo}">${contenido}</a>`:`<section class="dashboard-metric">${contenido}</section>`;
  }).join('');
  const perfil=h.estado.perfil||{};
  h.raiz.innerHTML=h.marco('inicio',`<main class="content dashboard"><div class="page-heading"><div><h1>Dashboard</h1><p>${paciente?'Mi atención':'Resumen del laboratorio'}</p></div><span class="dashboard-date">${e(new Intl.DateTimeFormat('es-EC',{dateStyle:'long'}).format(new Date()))}</span></div><div class="dashboard-metrics">${cifras}</div><div class="dashboard-columns"><section class="panel"><div class="panel-title">Mi actividad reciente</div>${actividad?`<div class="table-scroll"><table><thead><tr><th>Fecha</th><th>Acción</th><th>Registro</th></tr></thead><tbody>${actividad}</tbody></table></div>`:'<p class="empty">No hay actividad registrada.</p>'}</section><section class="panel dashboard-account"><h2>${paciente?'Mis datos':'Mi cuenta'}</h2><div class="dashboard-person"><div class="avatar" data-foto-usuario>${h.estado.foto?`<img src="${e(h.estado.foto)}" alt="Foto de perfil">`:e(h.estado.usuario.nombres[0]+h.estado.usuario.apellidos[0])}</div><strong>${e(h.estado.usuario.nombres+' '+h.estado.usuario.apellidos)}</strong></div><dl><dt>Correo</dt><dd>${e(perfil.correo||'Sin registrar')}</dd><dt>Teléfono</dt><dd>${e(perfil.telefono||'Sin registrar')}</dd></dl><a class="btn btn-secondary" href="#/perfil">${icono('Profile')} Mi perfil</a></section></div></main>`);
}
