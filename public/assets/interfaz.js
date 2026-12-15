export const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, caracter => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[caracter]));
export function etiquetaCampo(texto, obligatorio=false){
 const marcado=/\s*\*$/.test(texto);
 return `<span class="field-label">${escapar(texto.replace(/\s*\*$/,''))}${obligatorio||marcado?' <span class="required-mark" aria-hidden="true">*</span>':''}</span>`;
}
const iconos={Home:'house',Users:'users',Stethoscope:'stethoscope',Flask:'flask-conical',File:'file-text',Card:'credit-card',Chart:'chart-no-axes-combined',Settings:'settings',Logout:'log-out',ShieldCheck:'shield-check',Hospital:'hospital',Profile:'circle-user-round',Eye:'eye',EyeOff:'eye-off',Edit:'square-pen',Power:'power',Activate:'circle-check',Plus:'plus',Close:'x',Menu:'menu',Chevron:'chevron-down',Arrow:'arrow-right',Back:'arrow-left',Search:'search'};
export const icono = nombre => `<svg class="icono" width="20" height="20" aria-hidden="true" focusable="false"><use href="/assets/lucide.svg#${iconos[nombre]||'circle-user-round'}"></use></svg>`;
export const marcaSglc = `<span class="tube-mark" aria-hidden="true"><i></i><i></i></span>`;
export function identidadLaboratorio(estado,mostrarRuc=false){return `<span class="brand-symbol">${estado.marca?.logo?`<img class="lab-logo" src="${escapar(estado.marca.logo)}" alt="Logo del laboratorio">`:marcaSglc}</span><span class="brand-copy"><span class="brand-name">${escapar(estado.marca?.nombre||'SGLC')}</span>${mostrarRuc?`<small class="brand-ruc" data-ruc>${estado.marca?.ruc?'RUC '+escapar(estado.marca.ruc):''}</small>`:''}</span>`;}
export function actualizarIdentidad(estado){
 document.querySelectorAll('[data-brand]').forEach(elemento=>elemento.innerHTML=identidadLaboratorio(estado,Boolean(elemento.closest('.sidebar'))));
 document.querySelectorAll('[data-ruc]').forEach(elemento=>elemento.textContent=estado.marca?.ruc?'RUC '+estado.marca.ruc:'');
 document.title=estado.marca?.nombre||'Laboratorio clínico';
 const favicon=document.querySelector('link[rel=icon]');if(favicon&&estado.marca?.logo)favicon.href=estado.marca.logo;
}
export function actualizarFoto(estado, foto, contenedor=document) {
 estado.foto=foto||null;
 if(estado.perfil)estado.perfil.foto=estado.foto;
 const iniciales=escapar(((estado.usuario?.nombres?.[0]||'')+(estado.usuario?.apellidos?.[0]||'')).toUpperCase());
 const contenido=estado.foto?`<img src="${escapar(estado.foto)}" alt="Foto de perfil">`:iniciales;
 contenedor.querySelectorAll('[data-foto-usuario]').forEach(elemento=>elemento.innerHTML=contenido);
}
export function ilustracion() {
  return `<div class="lab-illustration" aria-hidden="true"><div class="rack"></div><div class="rack-top"></div><div class="test-tube t1"><i></i></div><div class="test-tube t2"><i></i></div><div class="test-tube t3"><i></i></div>${[[310,35],[340,50],[8,80],[38,95],[270,215],[300,230]].map(([x,y])=>`<img class="molecule" src="/assets/figma/imgMolecule.svg" style="left:${x}px;top:${y}px" alt="">`).join('')}${[[315,40],[13,85],[275,220]].map(([x,y])=>`<span class="bond" style="left:${x}px;top:${y}px"></span>`).join('')}</div>`;
}
export const politicaContrasena = () => `<div class="password-policy full compact-policy"><div class="strength-heading"><strong>Seguridad de la contraseña</strong><span id="strength-label">Sin evaluar</span></div><div id="password-strength" class="strength-meter" data-nivel="0" role="meter" aria-label="Seguridad estimada" aria-valuemin="0" aria-valuemax="4" aria-valuenow="0"><i></i><i></i><i></i><i></i></div><ul class="password-rules"><li id="password-length-rule">Al menos 10 caracteres</li><li id="password-bytes-rule">Longitud permitida</li><li id="password-match-rule">Las contraseñas coinciden</li></ul><div class="password-recommendations"><span>Recomendado:</span><span id="password-lower-rule">minúsculas</span><span id="password-upper-rule">mayúsculas</span><span id="password-number-rule">números</span><span id="password-symbol-rule">símbolos</span></div><p>Se permiten letras, números, espacios y símbolos. Una frase larga mejora la seguridad.</p></div>`;

export function crearMarco(estado, pagina, contenido) {
  const usuario=estado.usuario;
  const permitido=modulo=>usuario.permisos.some(p=>p.modulo===modulo&&p.accion==='consultar'&&p.alcance==='todos');
  const enlaces={inicio:['Inicio','Home'],pacientes:['Pacientes','Users'],medicos:['Médicos','Stethoscope'],examenes:['Exámenes y precios','Flask'],usuarios:['Usuarios','Settings'],roles:['Roles y permisos','ShieldCheck'],laboratorio:['Laboratorio','Hospital'],perfil:['Mi perfil','Profile']};
  const enlace=clave=>`<a class="nav-item ${pagina===clave?'active':''}" ${pagina===clave?'aria-current="page"':''} href="#/${clave}">${icono(enlaces[clave][1])}<span>${enlaces[clave][0]}</span></a>`;
  const gruposMenu=[['Gestión',['pacientes','medicos']],['Exámenes',['examenes']],['Configuración',['usuarios','roles','laboratorio']]];
  const grupoAbierto=gruposMenu.find(([,claves])=>claves.includes(pagina)&&claves.some(permitido))?.[0];
  const grupo=(nombre,claves,simbolo)=>{
    const visibles=claves.filter(permitido);return visibles.length?`<details class="nav-group" name="navegacion-principal" ${nombre===grupoAbierto?'open':''}><summary>${icono(simbolo)}<strong>${nombre}</strong><span>${icono('Chevron')}</span></summary><div>${visibles.map(enlace).join('')}</div></details>`:'';
  };
  const nombre=escapar(`${usuario.nombres} ${usuario.apellidos}`);
  const iniciales=escapar((usuario.nombres[0]+usuario.apellidos[0]).toUpperCase());
  const roles=usuario.perfilActivo==='paciente'?'Paciente':escapar(usuario.roles.join(' · ')||'Personal');
  const avatar=estado.foto?`<img src="${escapar(estado.foto)}" alt="Foto de perfil">`:iniciales;
  return `<div class="shell"><aside class="sidebar"><a class="brand" data-brand href="#/inicio" aria-label="Ir al dashboard" title="Ir al dashboard">${identidadLaboratorio(estado,true)}</a><nav aria-label="Menú principal">${enlace('inicio')}${grupo('Gestión',['pacientes','medicos'],'Users')}${grupo('Exámenes',['examenes'],'Flask')}${grupo('Configuración',['usuarios','roles','laboratorio'],'Settings')}<div class="nav-separator"></div>${enlace('perfil')}</nav><div class="sidebar-bottom"><a class="side-profile" href="#/perfil"><div class="avatar" data-foto-usuario>${avatar}</div><div><strong>${nombre}</strong><small>${roles}</small></div></a>${usuario.perfiles?.length>1?`<button class="nav-item switch-profile" id="cambiar-perfil">${icono('Profile')}<span>Cambiar perfil</span></button>`:''}<button class="nav-item logout" id="logout">${icono('Logout')}<span>Cerrar sesión</span></button></div></aside><div class="workspace"><header class="topbar"><button class="btn btn-secondary mobile-menu" id="mobile-menu" aria-label="Mostrar menú" aria-expanded="false">${icono('Menu')}</button><a class="user-profile" href="#/perfil"><div class="avatar" id="initials" data-foto-usuario>${avatar}</div><div><strong id="display-name">${nombre}</strong><small id="display-role">${roles}</small></div></a></header>${contenido}</div></div>`;
}
