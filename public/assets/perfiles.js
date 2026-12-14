import {escapar as e,icono,identidadLaboratorio} from './interfaz.js';

export function mostrarSelectorPerfil(h,obligatorio=false){
  document.querySelector('#selector-perfil')?.remove();
  if(obligatorio)h.raiz.innerHTML=`<main class="profile-select-stage"><div class="brand" data-brand>${identidadLaboratorio(h.estado)}</div></main>`;
  const modal=document.createElement('dialog');modal.id='selector-perfil';modal.className='profile-selector';modal.setAttribute('aria-labelledby','titulo-selector');
  modal.innerHTML=`<div class="dialog-header"><h2 id="titulo-selector">¿Cómo deseas ingresar?</h2>${obligatorio?'':`<button class="btn btn-link" data-cerrar aria-label="Cerrar">${icono('Close')}</button>`}</div><div class="dialog-body"><div class="profile-options">${h.estado.usuario.perfiles.map(p=>`<button class="profile-option" data-perfil="${e(p.codigo)}">${icono(p.codigo==='paciente'?'Profile':'Hospital')}<span><strong>${e(p.nombre)}</strong><small>${e(p.descripcion)}</small></span>${icono('Arrow')}</button>`).join('')}</div><p class="error-message" role="alert" hidden></p><div class="form-footer"><button class="btn btn-link" data-salir>Cerrar sesión</button></div></div>`;
  h.raiz.append(modal);
  if(obligatorio)modal.addEventListener('cancel',evento=>evento.preventDefault());
  modal.querySelector('[data-cerrar]')?.addEventListener('click',()=>modal.close());
  modal.querySelector('[data-salir]').onclick=h.salir;
  modal.querySelectorAll('[data-perfil]').forEach(boton=>boton.onclick=async()=>{
    modal.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{
      await h.api('/auth/perfil',{method:'POST',body:JSON.stringify({perfil:boton.dataset.perfil})});
      modal.close();h.estado.usuario=await h.api('/auth/session');
      if(location.hash==='#/inicio')window.dispatchEvent(new Event('hashchange'));else location.hash='#/inicio';
    }catch(error){const alerta=modal.querySelector('.error-message');alerta.hidden=false;alerta.textContent=error.message;}
    finally{modal.querySelectorAll('button').forEach(b=>b.disabled=false);}
  });
  modal.showModal();
}
