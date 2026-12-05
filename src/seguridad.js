// Reglas del servidor separadas de Express para poder evaluarlas directamente.
export function validarSecreto(secreto) {
  if (!secreto || secreto.length < 32 || secreto.startsWith('REEMPLAZAR')) {
    throw new Error('Configura JWT_SECRET con un valor aleatorio de al menos 32 caracteres.');
  }
}

export function puede(usuario, accion, todos = false) {
  return usuario.permisos.some(permiso => permiso.modulo === 'pacientes'
    && permiso.accion === accion && (!todos || permiso.alcance === 'todos'));
}

export function revocarSesion(sesionesRevocadas, sesion, ahora) {
  for (const [identificador, expiracion] of sesionesRevocadas) {
    if (expiracion <= ahora) sesionesRevocadas.delete(identificador);
  }
  sesionesRevocadas.set(sesion.jti, sesion.exp);
}
