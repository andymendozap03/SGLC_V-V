from fastapi import Depends, Request
from fastapi.responses import JSONResponse
from ..dominio.validacion import objeto, opcion
from ..dominio.seguridad import revocar_sesion
import time


def registrar_perfiles(aplicacion,autenticar,emitir_sesion,revocadas,cerrojo,error_http):
    @aplicacion.get('/api/auth/perfiles')
    def perfiles(usuario=Depends(autenticar)):
        return {'perfiles':usuario.get('perfiles',[]),'perfilActivo':usuario.get('perfilActivo')}

    @aplicacion.post('/api/auth/perfil')
    def elegir(solicitud: Request,usuario=Depends(autenticar)):
        objeto(solicitud.state.datos,('perfil',))
        perfil=opcion(solicitud.state.datos,'perfil',('personal','paciente'))
        if perfil not in [p['codigo'] for p in usuario.get('perfiles',[])]:
            raise error_http(403,'Ese perfil no está disponible para tu cuenta.')
        with cerrojo:
            revocar_sesion(revocadas,solicitud.state.sesion,time.time())
        respuesta=JSONResponse({'message':'Perfil seleccionado.','perfilActivo':perfil})
        emitir_sesion(respuesta,usuario['idUsuario'],perfil)
        return respuesta
