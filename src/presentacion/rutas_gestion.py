"""Controladores HTTP: autenticación y delegación de casos de uso."""
import hashlib
import logging
from fastapi import APIRouter, Depends, Request, BackgroundTasks
from fastapi.responses import Response
from ..negocio.validacion import objeto, texto, validar_identificador
from ..negocio.validacion_gestion import MODULOS


def registrar_gestion(aplicacion, servicios, imagenes, autenticar, limites, limitar_intentos, invalidar_sesiones, error_http):
    rutas = APIRouter(prefix='/api')

    def permiso(modulo, accion):
        def comprobar(usuario=Depends(autenticar)):
            if not any(p['modulo'] == modulo and p['accion'] == accion and p['alcance'] == 'todos' for p in usuario.get('permisos', [])):
                raise error_http(403, 'No tienes permiso para esta acción.')
            return usuario
        return comprobar

    def controlar(clase, clave, ventana, cantidad):
        if limitar_intentos:
            limites.consumir(clase, clave, ventana, cantidad, 'Alcanzaste el límite de intentos. Vuelve a intentarlo más tarde.')

    def enviar(correo):
        try:
            servicios.solicitar_codigo(correo)
        except Exception:
            logging.getLogger('sglc').error('No se pudo enviar el correo de recuperación. Revisa la configuración SMTP.')

    @rutas.get('/marca')
    def marca():
        laboratorio = servicios.laboratorio()
        datos = imagenes.obtener('laboratorio', laboratorio['idLaboratorio']) if laboratorio else None
        return {'nombre': laboratorio['nombre'] if laboratorio else 'SGLC',
                'ruc': laboratorio['ruc'] if laboratorio else '',
                'logo': '/api/marca/logo?v='+hashlib.sha256(datos).hexdigest() if datos else None}

    @rutas.get('/marca/logo')
    def logo():
        laboratorio = servicios.laboratorio()
        datos = imagenes.obtener('laboratorio', laboratorio['idLaboratorio']) if laboratorio else None
        if datos is None:
            raise error_http(404, 'Logo no disponible.')
        return Response(content=datos, media_type='image/png', headers={'Cache-Control': 'no-cache'})

    @rutas.post('/auth/recuperacion/solicitar', status_code=202)
    def solicitar(solicitud: Request, tareas: BackgroundTasks):
        objeto(solicitud.state.datos, ('correo',))
        correo = servicios.correo_recuperacion(solicitud.state.datos)
        if not servicios.correo.configurado:
            raise error_http(503, 'La recuperación por correo aún no está disponible. Contacta al administrador.')
        ip = solicitud.client.host if solicitud.client else ''
        clave = hashlib.sha256(correo.encode()).hexdigest()
        controlar('recuperar-envio-ip', ip, 3600, 10)
        controlar('recuperar-envio-cuenta', clave, 600, 3)
        tareas.add_task(enviar, correo)
        return {'message': 'Si existe una cuenta asociada, recibirás un código válido por 10 minutos.'}

    @rutas.post('/auth/recuperacion/confirmar')
    def recuperar(solicitud: Request):
        correo = servicios.correo_recuperacion(solicitud.state.datos)
        ip = solicitud.client.host if solicitud.client else ''
        controlar('recuperar-intentos-ip', ip, 900, 20)
        controlar('recuperar-intentos-cuenta', hashlib.sha256(correo.encode()).hexdigest(), 900, 5)
        usuario = servicios.recuperar(solicitud.state.datos)
        invalidar_sesiones(usuario)
        return {'message': 'Contraseña actualizada. Ya puedes iniciar sesión.'}

    @rutas.get('/dashboard')
    def dashboard(usuario=Depends(autenticar)):
        return servicios.dashboard(usuario)

    @rutas.get('/perfil')
    def perfil(usuario=Depends(autenticar)):
        datos = servicios.perfil(usuario['idUsuario'])
        foto = imagenes.obtener('perfil', usuario['idUsuario'], usuario['idUsuario'])
        datos['foto'] = '/api/perfil/foto?v='+hashlib.sha256(foto).hexdigest() if foto is not None else None
        return datos

    @rutas.put('/perfil')
    def guardar_perfil(solicitud: Request, usuario=Depends(autenticar)):
        return servicios.guardar_perfil(usuario['idUsuario'], solicitud.state.datos)

    @rutas.get('/perfil/foto')
    def foto(usuario=Depends(autenticar)):
        datos = imagenes.obtener('perfil', usuario['idUsuario'], usuario['idUsuario'])
        if datos is None:
            raise error_http(404, 'Foto no disponible.')
        return Response(content=datos, media_type='image/png', headers={'Cache-Control': 'private, no-store'})

    @rutas.put('/perfil/foto')
    def guardar_foto(solicitud: Request, usuario=Depends(autenticar)):
        objeto(solicitud.state.datos, ('imagen',))
        return imagenes.guardar('perfil', usuario['idUsuario'], solicitud.state.datos.get('imagen'), usuario['idUsuario'])

    @rutas.put('/perfil/contrasena')
    def cambiar_clave(solicitud: Request, usuario=Depends(autenticar)):
        resultado = servicios.cambiar_contrasena(usuario['idUsuario'], solicitud.state.datos)
        invalidar_sesiones(usuario['idUsuario'])
        return resultado

    @rutas.get('/laboratorio')
    def laboratorio(_usuario=Depends(permiso('laboratorio', 'consultar'))):
        return servicios.laboratorio()

    @rutas.put('/laboratorio')
    def guardar_laboratorio(solicitud: Request, usuario=Depends(permiso('laboratorio', 'editar'))):
        return servicios.guardar_laboratorio(usuario['idUsuario'], solicitud.state.datos)

    @rutas.put('/laboratorio/logo')
    def guardar_logo(solicitud: Request, usuario=Depends(permiso('laboratorio', 'editar'))):
        objeto(solicitud.state.datos, ('imagen',))
        laboratorio = servicios.laboratorio()
        if not laboratorio:
            raise error_http(400, 'Guarda primero la información del laboratorio.')
        return imagenes.guardar('laboratorio', laboratorio['idLaboratorio'], solicitud.state.datos.get('imagen'), usuario['idUsuario'])

    @rutas.post('/examenes/parametros/{identificador}/referencia/evaluar')
    def evaluar_referencia(identificador: str, solicitud: Request, usuario=Depends(permiso('examenes', 'consultar'))):
        return servicios.evaluar_referencia(usuario['idUsuario'], identificador, solicitud.state.datos)

    def agregar_modulo(modulo):
        @rutas.get('/' + modulo + '/catalogos')
        def catalogos(usuario=Depends(permiso(modulo, 'consultar'))):
            return servicios.repositorio.catalogos(usuario['idUsuario'], modulo)

        @rutas.post('/' + modulo + '/catalogos', status_code=201)
        def agregar_catalogo(solicitud: Request, usuario=Depends(permiso(modulo, 'crear'))):
            return servicios.agregar_catalogo(usuario['idUsuario'], modulo, solicitud.state.datos)

        @rutas.get('/' + modulo + '/persona')
        def persona(solicitud: Request, usuario=Depends(permiso(modulo, 'crear'))):
            return servicios.persona(usuario['idUsuario'], modulo, dict(solicitud.query_params))

        @rutas.get('/' + modulo)
        def listar(solicitud: Request, usuario=Depends(permiso(modulo, 'consultar'))):
            return servicios.listar(usuario['idUsuario'], modulo, dict(solicitud.query_params))

        @rutas.post('/' + modulo, status_code=201)
        def crear(solicitud: Request, usuario=Depends(permiso(modulo, 'crear'))):
            return servicios.guardar(usuario['idUsuario'], modulo, None, solicitud.state.datos)

        @rutas.put('/' + modulo + '/{identificador}')
        def editar(identificador: str, solicitud: Request, usuario=Depends(permiso(modulo, 'editar'))):
            return servicios.guardar(usuario['idUsuario'], modulo, validar_identificador(identificador), solicitud.state.datos)

        @rutas.patch('/' + modulo + '/{identificador}/estado')
        def estado(identificador: str, solicitud: Request, usuario=Depends(permiso(modulo, 'activar'))):
            return servicios.estado(usuario['idUsuario'], modulo, identificador, solicitud.state.datos)

    for modulo in MODULOS:
        agregar_modulo(modulo)
    aplicacion.include_router(rutas)
