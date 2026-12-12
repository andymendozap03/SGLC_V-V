"""API compatible con el frontend existente; FastAPI sustituye a Express."""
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
from .servicios import Servicios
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
        'P0002': (404, 'Paciente no encontrado.'),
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
                if not self.registros[clave] or self.registros[clave][-1] <= ahora - 900:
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
                     produccion=False, limitar_intentos=True, cerrar_conexiones=False):
    validar_secreto(secreto)
    secreto_firma = secreto + ':' + secrets.token_hex(32)
    sesiones_revocadas, cerrojo_sesiones = {}, RLock()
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
                        if len(cuerpo) > 24 * 1024:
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

    def emitir_sesion(respuesta, identificador):
        ahora = int(time.time())
        token = jwt.encode({'sub': str(identificador), 'jti': secrets.token_hex(16),
            'iat': ahora, 'exp': ahora + 7200, 'iss': 'medilab', 'aud': 'medilab-web'},
            secreto_firma, algorithm='HS256')
        respuesta.set_cookie('medilab_session', token, max_age=7200,
            httponly=True, secure=produccion, samesite='strict', path='/')

    def autenticar(solicitud: Request):
        try:
            sesion = jwt.decode(solicitud.cookies.get('medilab_session', ''), secreto_firma,
                algorithms=['HS256'], issuer='medilab', audience='medilab-web',
                options={'require': ['sub', 'jti', 'exp', 'iat']})
            with cerrojo_sesiones:
                if sesion['jti'] in sesiones_revocadas:
                    raise jwt.InvalidTokenError()
        except jwt.InvalidTokenError:
            raise ErrorHTTP(401, 'Inicia sesión para continuar.')
        usuario = servicios.obtener_usuario_sesion(sesion['sub'])
        if not usuario:
            raise ErrorHTTP(401, 'La cuenta no está disponible.')
        solicitud.state.sesion = sesion
        return usuario

    def exigir_permiso(accion, todos=False):
        def comprobar(usuario=Depends(autenticar)):
            if not puede(usuario, accion, todos):
                raise ErrorHTTP(403, 'No tienes permiso para esta acción.')
            return usuario
        return comprobar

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
        datos = validar_documento(dict(solicitud.query_params))
        filas = conexiones.consultar('SELECT public.fn_persona_por_documento(%s,%s,%s) AS persona',
            [usuario['idUsuario'], datos['tipoDocumento'], datos['numeroDocumento']])
        return {'persona': filas[0]['persona']}

    @aplicacion.get('/api/pacientes')
    def listar(solicitud: Request, usuario=Depends(exigir_permiso('consultar'))):
        return servicios.listar_pacientes(usuario['idUsuario'], dict(solicitud.query_params))

    @aplicacion.get('/api/pacientes/{identificador}')
    def obtener(identificador: str, usuario=Depends(exigir_permiso('consultar'))):
        paciente = servicios.obtener_paciente(usuario['idUsuario'], identificador)
        if paciente is None:
            raise ErrorHTTP(404, 'Paciente no encontrado.')
        return paciente

    @aplicacion.post('/api/pacientes', status_code=201)
    def crear(solicitud: Request, usuario=Depends(exigir_permiso('crear', True))):
        return servicios.guardar_paciente(usuario['idUsuario'], None, solicitud.state.datos)

    @aplicacion.put('/api/pacientes/{identificador}')
    def editar(identificador: str, solicitud: Request, usuario=Depends(exigir_permiso('editar'))):
        return servicios.guardar_paciente(usuario['idUsuario'], identificador, solicitud.state.datos)

    @aplicacion.patch('/api/pacientes/{identificador}/estado')
    def cambiar_estado(identificador: str, solicitud: Request, usuario=Depends(exigir_permiso('activar', True))):
        return servicios.cambiar_estado_paciente(usuario['idUsuario'], identificador, solicitud.state.datos)

    @aplicacion.api_route('/api/{ruta:path}', methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'])
    def ruta_api_desconocida(ruta: str):
        raise ErrorHTTP(404, 'Ruta no encontrada.')

    aplicacion.mount('/', StaticFiles(directory=Path(__file__).resolve().parents[1] / 'public', html=True), name='publico')
    return aplicacion
