"""Casos de uso de administración y autoservicio."""
import hashlib
import hmac
import re
import secrets
from .validacion import (validar_busqueda, validar_documento, validar_persona,
    validar_identificador, validar_estado_paciente, objeto, texto, opcion, rechazar, CAMPOS_PERSONA)
from .referencias import validar_evaluacion
from .validacion_gestion import validar_gestion, validar_laboratorio, contrasena_nueva


class ServiciosGestion:
    def __init__(self, repositorio, correo, secreto, generar_hash, comparar_hash):
        self.repositorio, self.correo, self.secreto = repositorio, correo, secreto
        self.generar_hash, self.comparar_hash = generar_hash, comparar_hash

    def listar(self, usuario, modulo, entrada):
        filtros = validar_busqueda(entrada)
        filtros['tipo'] = opcion(entrada, 'tipo', ('todos', 'personal', 'pacientes'), 'personal' if modulo == 'usuarios' else 'todos')
        return self.repositorio.listar(usuario, modulo, filtros)

    def guardar(self, usuario, modulo, identificador, entrada):
        datos = validar_gestion(modulo, entrada, identificador is None)
        huella = self.generar_hash(datos.pop('contrasena'), 12) if 'contrasena' in datos else None
        return self.repositorio.guardar(usuario, modulo, validar_identificador(identificador) if identificador else None, datos, huella)

    def estado(self, usuario, modulo, identificador, entrada):
        return self.repositorio.estado(usuario, modulo, validar_identificador(identificador), validar_estado_paciente(entrada)['activo'])

    def persona(self, usuario, modulo, entrada):
        return {'persona': self.repositorio.persona(usuario, modulo, validar_documento(entrada))}

    def agregar_catalogo(self, usuario, modulo, entrada):
        objeto(entrada, ('nombre',))
        return self.repositorio.agregar_catalogo(usuario, modulo, texto(entrada, 'nombre', 150))

    def perfil(self, usuario):
        return self.repositorio.perfil(usuario)

    def guardar_perfil(self, usuario, entrada):
        objeto(entrada, CAMPOS_PERSONA)
        actual = self.repositorio.perfil(usuario)
        datos = validar_persona({**entrada, 'tipoDocumento': actual['tipoDocumento'], 'numeroDocumento': actual['numeroDocumento']})
        return self.repositorio.guardar_perfil(usuario, datos)

    def laboratorio(self):
        filas = self.repositorio.laboratorio()
        return filas[0]['resultado'] if filas else None

    def guardar_laboratorio(self, usuario, entrada):
        return self.repositorio.guardar_laboratorio(usuario, validar_laboratorio(entrada))

    def correo_recuperacion(self, entrada):
        correo = texto(entrada, 'correo', 254).lower()
        if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', correo):
            rechazar('correo', 'Escribe un correo válido.')
        return correo

    def huella_codigo(self, usuario, codigo):
        return hmac.new(self.secreto.encode(), f'recuperacion:{usuario}:{codigo}'.encode(), hashlib.sha256).hexdigest()

    def solicitar_codigo(self, correo):
        cuenta = self.repositorio.cuenta_correo(correo)
        if cuenta:
            codigo = f'{secrets.randbelow(1000000):06d}'
            if self.repositorio.crear_recuperacion(cuenta['idUsuario'], self.huella_codigo(cuenta['idUsuario'], codigo)):
                self.correo.enviar_codigo(cuenta['correo'], codigo)

    def recuperar(self, entrada):
        objeto(entrada, ('correo', 'codigo', 'contrasena', 'confirmarContrasena'))
        correo = self.correo_recuperacion(entrada)
        codigo = texto(entrada, 'codigo', 6, 6)
        if not re.fullmatch(r'[0-9]{6}', codigo):
            rechazar('codigo', 'El código debe tener seis dígitos.')
        clave = contrasena_nueva(entrada)
        cuenta = self.repositorio.cuenta_correo(correo)
        # El hash se calcula también para cuentas ausentes; no se revela su existencia.
        hash_nuevo = self.generar_hash(clave, 12)
        if not cuenta or not self.repositorio.recuperar(cuenta['idUsuario'], self.huella_codigo(cuenta['idUsuario'], codigo), hash_nuevo):
            rechazar('codigo', 'Código incorrecto, vencido o ya utilizado.')
        return cuenta['idUsuario']

    def cambiar_contrasena(self, usuario, entrada):
        objeto(entrada, ('actual', 'contrasena', 'confirmarContrasena'))
        actual = texto(entrada, 'actual', 200, recortar=False)
        nueva = contrasena_nueva(entrada)
        guardada = self.repositorio.credencial(usuario)
        if not self.comparar_hash(actual, guardada):
            rechazar('actual', 'La contraseña actual no es correcta.')
        if not self.repositorio.cambiar_clave(usuario, guardada, self.generar_hash(nueva, 12)):
            rechazar('actual', 'La contraseña cambió. Vuelve a iniciar sesión.')
        return {'message': 'Contraseña actualizada. Inicia sesión nuevamente.'}

    def dashboard(self, usuario):
        modulos=[m for m in ('pacientes','medicos','examenes','usuarios') if any(p['modulo']==m and p['accion']=='consultar' and p['alcance']=='todos' for p in usuario.get('permisos',[]))]
        return self.repositorio.dashboard(usuario['idUsuario'],usuario.get('perfilActivo','personal'),modulos)

    def evaluar_referencia(self, usuario, parametro, entrada):
        return self.repositorio.evaluar_referencia(usuario, validar_identificador(parametro), validar_evaluacion(entrada))
