"""Casos de uso de acceso y pacientes; sin dependencia de HTTP ni SQL."""
from ..dominio.validacion import (validar_registro, validar_acceso, validar_identificador,
    validar_busqueda, validar_persona, validar_estado_paciente, validar_documento)
from ..infraestructura.repositorio_base import RepositorioBase


class Servicios:
    def __init__(self, conexiones, generar_hash, comparar_hash, hash_simulado):
        self.conexiones = conexiones
        self.repositorio = RepositorioBase(conexiones)
        self.generar_hash, self.comparar_hash = generar_hash, comparar_hash
        self.hash_simulado = hash_simulado

    def consultar_estado_inicial(self):
        return {'necesitaAdministrador': not self.repositorio.configurado()}

    def registrar_usuario(self, entrada):
        datos = validar_registro(entrada)
        hash_nuevo = self.generar_hash(datos['contrasena'], 12)
        persona = {k:v for k,v in datos.items() if k not in ('contrasena','confirmarContrasena')}
        resultado = self.repositorio.registrar(persona, hash_nuevo)
        return {'idUsuario':resultado['p_id_usuario'],'esAdministrador':resultado['p_es_administrador']}

    def verificar_credenciales(self, entrada):
        datos = validar_acceso(entrada)
        usuario = self.repositorio.usuario_login(datos['nombreUsuario'])
        valido = self.comparar_hash(datos['contrasena'],usuario['contrasenaHash'] if usuario else self.hash_simulado)
        if not usuario or not valido:
            return None
        self.repositorio.registrar_acceso(usuario['idUsuario'])
        return usuario['idUsuario']

    def obtener_usuario_sesion(self, identificador):
        return self.repositorio.sesion(validar_identificador(identificador))

    def listar_pacientes(self, id_usuario, filtros):
        return self.repositorio.listar(id_usuario,validar_busqueda(filtros))

    def obtener_paciente(self, id_usuario, identificador):
        return self.repositorio.obtener(id_usuario,validar_identificador(identificador))

    def guardar_paciente(self, id_usuario, identificador, entrada):
        datos = validar_persona(entrada)
        identificador = None if identificador is None else validar_identificador(identificador)
        return {'idPaciente':self.repositorio.guardar(id_usuario,identificador,datos)}

    def cambiar_estado_paciente(self, id_usuario, identificador, entrada):
        datos = validar_estado_paciente(entrada)
        self.repositorio.estado(id_usuario,validar_identificador(identificador),datos['activo'])
        return {'message':'Estado actualizado.'}

    def persona_documento(self, id_usuario, entrada):
        return {'persona':self.repositorio.persona_documento(id_usuario,validar_documento(entrada))}

    def listar_propios(self, usuario, filtros):
        return self.repositorio.listar_propios(usuario, validar_busqueda(filtros))

    def obtener_propio(self, usuario, identificador):
        return self.repositorio.obtener_propio(usuario, validar_identificador(identificador))

    def guardar_propio(self, usuario, identificador, entrada):
        return {'idPaciente':self.repositorio.guardar_propio(usuario,validar_identificador(identificador),validar_persona(entrada))}
