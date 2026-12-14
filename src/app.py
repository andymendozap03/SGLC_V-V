"""Composición del monolito: middleware, sesiones y registro de controladores."""
import json
import logging
import secrets
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
from threading import RLock
import jwt
from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException
from .seguridad import validar_secreto, puede, revocar_sesion, generar_hash, comparar_hash, origen_permitido
from .dominio.perfiles import aplicar_perfil
from .presentacion.rutas_perfiles import registrar_perfiles
from .aplicacion.servicios import Servicios
from .aplicacion.servicios_gestion import ServiciosGestion
from .infraestructura.repositorio_gestion import RepositorioGestion
from .infraestructura.correo import CorreoSMTP
from .infraestructura.imagenes import AlmacenImagenes
from .presentacion.rutas_base import registrar_rutas_base
from .presentacion.rutas_gestion import registrar_gestion
from .validacion import ErrorValidacion, validar_acceso, validar_registro, validar_documento


class ErrorHTTP(Exception):
    def __init__(self, estado, mensaje):
        self.estado, self.mensaje = estado, mensaje


def respuesta_error(error):
    if isinstance(error, ErrorHTTP):
        return JSONResponse({'message': error.mensaje}, status_code=error.estado)
    if isinstance(error, ErrorValidacion):
        return JSONResponse({'message': str(error), 'errors': error.errores}, status_code=400)
    codigo = getattr(error, 'sqlstate', None) or getattr(error, 'code', None)
    mensajes = {
        '23505': (409, 'Ya existe una persona con ese documento o una cuenta con ese nombre de usuario.'),
        'P0002': (404, 'Registro no encontrado.'),
        '23503': (400, 'Revisa las relaciones seleccionadas: algún registro no está disponible.'),
        '42501': (403, 'No tienes permiso para esta acción.'),
        '22023': (400, 'Los datos enviados no son válidos.'),
        '22007': (400, 'Los datos enviados no son válidos.'),
        '22008': (400, 'Los datos enviados no son válidos.')}
    if codigo in mensajes:
        estado, mensaje = mensajes[codigo]
    elif codigo in ('ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH',
                     'EAI_AGAIN', 'ENOTFOUND', '57P01', '57P02', '57P03') or str(codigo).startswith('08') or type(error).__name__ in ('PoolTimeout', 'OperationalError'):
        estado, mensaje = 503, 'El servicio no está disponible temporalmente. Intenta de nuevo más tarde.'
    else:
        logging.getLogger('sglc').error('Error de aplicación: %s', codigo or type(error).__name__)
        estado, mensaje = 500, 'No se pudo completar la operación por un error interno.'
    return JSONResponse({'message': mensaje}, status_code=estado)


class Limites:
    """Ventanas por IP para una instancia, como el servidor anterior."""
    def __init__(self):
        self.registros = defaultdict(deque)
        self.cerrojo = RLock()

    def consumir(self, clase, ip, ventana, limite, mensaje):
        ahora = time.monotonic()
        with self.cerrojo:
            # Retira claves abandonadas para no acumular IP indefinidamente.
            for clave in list(self.registros):
                if not self.registros[clave] or self.registros[clave][-1] <= ahora - 86400:
                    del self.registros[clave]
            cola = self.registros[(clase, ip)]
            while cola and cola[0] <= ahora - ventana:
                cola.popleft()
            if len(cola) >= limite:
                raise ErrorHTTP(429, mensaje)
            cola.append(ahora)
            return (clase, ip), ahora

    def deshacer(self, reserva):
        clave, instante = reserva
        with self.cerrojo:
            try:
                self.registros[clave].remove(instante)
            except (KeyError, ValueError):
                pass


def crear_aplicacion(conexiones, secreto, origen='http://localhost:3000',
                     produccion=False, limitar_intentos=True, cerrar_conexiones=False, carpeta_imagenes=None):
    validar_secreto(secreto)
    secreto_firma = secreto + ':' + secrets.token_hex(32)
    sesiones_revocadas, cerrojo_sesiones = {}, RLock()
    versiones_sesion = {}
    limites = Limites()
    servicios = Servicios(conexiones, generar_hash, comparar_hash, generar_hash(secrets.token_hex(32)))

    @asynccontextmanager
    async def ciclo_vida(_aplicacion):
        yield
        if cerrar_conexiones:
            await run_in_threadpool(conexiones.cerrar)

    aplicacion = FastAPI(lifespan=ciclo_vida, docs_url=None, redoc_url=None, openapi_url=None)
    aplicacion.state.servicios = servicios
    aplicacion.state.limites = limites

    @aplicacion.middleware('http')
    async def proteger(solicitud: Request, siguiente):
        reserva = None
        clase = None
        es_api = solicitud.url.path == '/api' or solicitud.url.path.startswith('/api/')
        try:
            if es_api:
                if solicitud.method not in ('GET', 'HEAD', 'OPTIONS'):
                    if not origen_permitido(solicitud.headers.get('origin'), origen, produccion):
                        raise ErrorHTTP(403, 'Solicitud de origen no permitido.')
                    if solicitud.headers.get('content-type', '').split(';')[0].strip().lower() != 'application/json':
                        raise ErrorHTTP(403, 'El formulario debe enviarse como JSON.')
                ip = solicitud.client.host if solicitud.client else 'desconocida'
                if limitar_intentos:
                    limites.consumir('api', ip, 60, 180, 'Demasiadas solicitudes. Intenta en un minuto.')
                if solicitud.method not in ('GET', 'HEAD', 'OPTIONS'):
                    cuerpo = bytearray()
                    async for bloque in solicitud.stream():
                        cuerpo.extend(bloque)
                        if len(cuerpo) > (3 * 1024 * 1024 if solicitud.url.path in ('/api/perfil/foto', '/api/laboratorio/logo') else (24 * 1024 if solicitud.url.path.startswith('/api/auth/') else 128 * 1024)):
                            raise ErrorHTTP(413, 'El formulario es demasiado grande.')
                    try:
                        # Rechaza NaN/Infinity, que tampoco admite JSON.parse.
                        def constante_invalida(_valor):
                            raise ValueError('Constante JSON inválida')
                        solicitud.state.datos = json.loads(cuerpo, parse_constant=constante_invalida)
                    except (ValueError, UnicodeError):
                        raise ErrorHTTP(400, 'Los datos enviados no son válidos.')
                    if solicitud.url.path in ('/api/auth/login', '/api/auth/register') and solicitud.method == 'POST':
                        clase = 'login' if solicitud.url.path.endswith('login') else 'registro'
                        validar = validar_acceso if clase == 'login' else validar_registro
                        solicitud.state.datos = validar(solicitud.state.datos)
                        if limitar_intentos:
                            mensaje = ('Se alcanzó el límite de accesos fallidos. Vuelve a intentar en 15 minutos.' if clase == 'login'
                                       else 'Se crearon muchas cuentas desde esta conexión. Intenta de nuevo en 15 minutos.')
                            reserva = limites.consumir(clase, ip, 900, 20, mensaje)
            respuesta = await siguiente(solicitud)
        except Exception as error:
            respuesta = respuesta_error(error)
        if reserva and ((clase == 'login' and respuesta.status_code < 400)
                        or (clase == 'registro' and respuesta.status_code >= 400)):
            limites.deshacer(reserva)
        if es_api:
            respuesta.headers['Cache-Control'] = 'no-store'
        respuesta.headers.update({
            'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN',
            'Referrer-Policy': 'no-referrer', 'Cross-Origin-Opener-Policy': 'same-origin',
            'Cross-Origin-Resource-Policy': 'same-origin', 'Origin-Agent-Cluster': '?1',
            'X-DNS-Prefetch-Control': 'off', 'X-Download-Options': 'noopen',
            'X-Permitted-Cross-Domain-Policies': 'none', 'X-XSS-Protection': '0',
            'Content-Security-Policy': "default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self' data:;object-src 'none';script-src 'self';script-src-attr 'none';style-src 'self' https: 'unsafe-inline'" + (';upgrade-insecure-requests' if produccion else '')})
        if produccion:
            respuesta.headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains'
        if respuesta.status_code == 429:
            respuesta.headers['Retry-After'] = '900' if clase else '60'
        return respuesta

    @aplicacion.exception_handler(Exception)
    async def error_general(_solicitud, error):
        return respuesta_error(error)

    @aplicacion.exception_handler(ErrorHTTP)
    @aplicacion.exception_handler(ErrorValidacion)
    async def error_controlado(_solicitud, error):
        return respuesta_error(error)

    @aplicacion.exception_handler(HTTPException)
    async def error_ruta(_solicitud, error):
        return JSONResponse({'message': 'Ruta no encontrada.' if error.status_code == 404 else 'Método no permitido.'}, status_code=error.status_code)

    def emitir_sesion(respuesta, identificador, perfil=None):
        ahora = int(time.time())
        token = jwt.encode({'sub': str(identificador), 'jti': secrets.token_hex(16),
            'perfil': perfil, 'version': versiones_sesion.get(identificador, 0), 'iat': ahora, 'exp': ahora + 7200, 'iss': 'medilab', 'aud': 'medilab-web'},
            secreto_firma, algorithm='HS256')
        respuesta.set_cookie('medilab_session', token, max_age=7200,
            httponly=True, secure=produccion, samesite='strict', path='/')

    def autenticar(solicitud: Request):
        try:
            sesion = jwt.decode(solicitud.cookies.get('medilab_session', ''), secreto_firma,
                algorithms=['HS256'], issuer='medilab', audience='medilab-web',
                options={'require': ['sub', 'jti', 'exp', 'iat']})
            with cerrojo_sesiones:
                if sesion['jti'] in sesiones_revocadas or sesion.get('version', 0) != versiones_sesion.get(int(sesion['sub']), 0):
                    raise jwt.InvalidTokenError()
        except (jwt.InvalidTokenError, ValueError, TypeError):
            raise ErrorHTTP(401, 'Inicia sesión para continuar.')
        usuario = servicios.obtener_usuario_sesion(sesion['sub'])
        if not usuario:
            raise ErrorHTTP(401, 'La cuenta no está disponible.')
        usuario = aplicar_perfil(usuario, sesion.get('perfil'))
        if usuario.get('requiereSeleccion') and solicitud.url.path not in ('/api/auth/session','/api/auth/perfiles','/api/auth/perfil','/api/auth/logout'):
            raise ErrorHTTP(409, 'Selecciona un perfil para continuar.')
        solicitud.state.sesion = sesion
        return usuario

    def exigir_permiso(accion, todos=False):
        def comprobar(usuario=Depends(autenticar)):
            if not puede(usuario, accion, todos):
                raise ErrorHTTP(403, 'No tienes permiso para esta acción.')
            return usuario
        return comprobar

    registrar_perfiles(aplicacion, autenticar, emitir_sesion, sesiones_revocadas, cerrojo_sesiones, ErrorHTTP)
    registrar_rutas_base(aplicacion, servicios, conexiones, autenticar, exigir_permiso,
        emitir_sesion, sesiones_revocadas, cerrojo_sesiones, produccion, ErrorHTTP)
    gestion = ServiciosGestion(RepositorioGestion(conexiones), CorreoSMTP(), secreto,
                              generar_hash, comparar_hash)
    aplicacion.state.gestion = gestion
    def invalidar_sesiones(usuario):
        with cerrojo_sesiones:
            versiones_sesion[usuario] = versiones_sesion.get(usuario, 0) + 1
    imagenes = AlmacenImagenes(carpeta_imagenes or Path(__file__).resolve().parents[1] / 'var/imagenes')
    aplicacion.state.imagenes = imagenes
    registrar_gestion(aplicacion, gestion, imagenes,
        autenticar, limites, limitar_intentos, invalidar_sesiones, ErrorHTTP)

    @aplicacion.api_route('/api/{ruta:path}', methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'])
    def ruta_api_desconocida(ruta: str):
        raise ErrorHTTP(404, 'Ruta no encontrada.')

    aplicacion.mount('/', StaticFiles(directory=Path(__file__).resolve().parents[1] / 'public', html=True), name='publico')
    return aplicacion
