"""Proyección de permisos según el espacio de trabajo seleccionado."""


def aplicar_perfil(usuario, elegido=None):
    # Compatibilidad con clientes y dobles que todavía no exponen roles detallados.
    if 'rolesDetalle' not in usuario:
        return usuario
    roles = usuario['rolesDetalle']
    opciones = []
    if any(r['codigo'] != 'paciente' for r in roles):
        opciones.append({'codigo':'personal','nombre':'Personal','descripcion':'Administración y gestión del laboratorio.'})
    if any(r['codigo'] == 'paciente' for r in roles):
        opciones.append({'codigo':'paciente','nombre':'Paciente','descripcion':'Mi información y seguimiento personal.'})
    codigos = [p['codigo'] for p in opciones]
    activo = elegido if elegido in codigos else codigos[0] if len(codigos) == 1 else None
    resultado = {k:v for k,v in usuario.items() if k not in ('permisosPorPerfil','rolesDetalle')}
    resultado.update(perfiles=opciones, perfilActivo=activo, requiereSeleccion=len(opciones)>1 and activo is None)
    resultado['permisos'] = usuario.get('permisosPorPerfil',{}).get(activo,[]) if activo else []
    resultado['roles'] = [r['nombre'] for r in roles if (r['codigo']=='paciente') == (activo=='paciente')] if activo else []
    return resultado
