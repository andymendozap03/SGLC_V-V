"""Controladores de acceso y pacientes."""
from fastapi import Depends, Request
from fastapi.responses import JSONResponse
from ..negocio.seguridad import puede, revocar_sesion
from ..negocio.validacion import validar_documento
import time

def registrar_rutas_base(aplicacion, servicios, conexiones, autenticar, exigir_permiso, emitir_sesion, sesiones_revocadas, cerrojo_sesiones, produccion, ErrorHTTP):
    @aplicacion.get('/api/auth/status')
    def estado_inicial():
        return servicios.consultar_estado_inicial()

    @aplicacion.post('/api/auth/register')
    def registrar(solicitud: Request):
        resultado = servicios.registrar_usuario(solicitud.state.datos)
        respuesta = JSONResponse({'esAdministrador': resultado['esAdministrador']}, status_code=201)
        emitir_sesion(respuesta, resultado['idUsuario'])
        return respuesta

    @aplicacion.post('/api/auth/login')
    def acceder(solicitud: Request):
        identificador = servicios.verificar_credenciales(solicitud.state.datos)
        if identificador is None:
            raise ErrorHTTP(401, 'Usuario o contraseña incorrectos.')
        respuesta = JSONResponse({'message': 'Sesión iniciada.'})
        emitir_sesion(respuesta, identificador)
        return respuesta

    @aplicacion.get('/api/auth/session')
    def consultar_sesion(usuario=Depends(autenticar)):
        return usuario

    @aplicacion.post('/api/auth/logout')
    def cerrar_sesion(solicitud: Request, _usuario=Depends(autenticar)):
        with cerrojo_sesiones:
            revocar_sesion(sesiones_revocadas, solicitud.state.sesion, time.time())
        respuesta = JSONResponse({'message': 'Sesión cerrada.'})
        respuesta.delete_cookie('medilab_session', path='/', httponly=True, secure=produccion, samesite='strict')
        return respuesta

    @aplicacion.get('/api/personas/por-documento')
    def persona_documento(solicitud: Request, usuario=Depends(exigir_permiso('crear', True))):
        if not puede(usuario, 'consultar', True):
            raise ErrorHTTP(403, 'No tienes permiso para esta acción.')
        return servicios.persona_documento(usuario['idUsuario'], dict(solicitud.query_params))

    @aplicacion.get('/api/pacientes')
    def listar(solicitud: Request, usuario=Depends(exigir_permiso('consultar'))):
        if usuario.get('perfilActivo') and not puede(usuario,'consultar',True):
            return servicios.listar_propios(usuario['idUsuario'], dict(solicitud.query_params))
        return servicios.listar_pacientes(usuario['idUsuario'], dict(solicitud.query_params))

    @aplicacion.get('/api/pacientes/{identificador}')
    def obtener(identificador: str, usuario=Depends(exigir_permiso('consultar'))):
        paciente = servicios.obtener_propio(usuario['idUsuario'], identificador) if usuario.get('perfilActivo') and not puede(usuario,'consultar',True) else servicios.obtener_paciente(usuario['idUsuario'], identificador)
        if paciente is None:
            raise ErrorHTTP(404, 'Paciente no encontrado.')
        return paciente

    @aplicacion.post('/api/pacientes', status_code=201)
    def crear(solicitud: Request, usuario=Depends(exigir_permiso('crear', True))):
        return servicios.guardar_paciente(usuario['idUsuario'], None, solicitud.state.datos)

    @aplicacion.put('/api/pacientes/{identificador}')
    def editar(identificador: str, solicitud: Request, usuario=Depends(exigir_permiso('editar'))):
        if usuario.get('perfilActivo') and not puede(usuario,'editar',True):
            return servicios.guardar_propio(usuario['idUsuario'], identificador, solicitud.state.datos)
        return servicios.guardar_paciente(usuario['idUsuario'], identificador, solicitud.state.datos)

    @aplicacion.patch('/api/pacientes/{identificador}/estado')
    def cambiar_estado(identificador: str, solicitud: Request, usuario=Depends(exigir_permiso('activar', True))):
        return servicios.cambiar_estado_paciente(usuario['idUsuario'], identificador, solicitud.state.datos)
