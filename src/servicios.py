"""Servicios independientes de HTTP; dependencias sustituibles en las pruebas."""
import json
from .validacion import (validar_registro, validar_acceso, validar_identificador,
                         validar_busqueda, validar_persona, validar_estado_paciente)


class Servicios:
    def __init__(self, conexiones, generar_hash, comparar_hash, hash_simulado):
        self.conexiones = conexiones
        self.generar_hash = generar_hash
        self.comparar_hash = comparar_hash
        self.hash_simulado = hash_simulado

    def consultar_estado_inicial(self):
        filas = self.conexiones.consultar('SELECT EXISTS(SELECT 1 FROM public."Usuario") AS configured')
        return {'necesitaAdministrador': not filas[0]['configured']}

    def registrar_usuario(self, entrada):
        datos = validar_registro(entrada)
        hash_nuevo = self.generar_hash(datos['contrasena'], 12)
        persona = {k: v for k, v in datos.items() if k not in ('contrasena', 'confirmarContrasena')}
        filas = self.conexiones.consultar(
            'CALL public.sp_registrar_usuario(%s::jsonb, %s::text, NULL::integer, NULL::boolean)',
            [json.dumps(persona, ensure_ascii=False), hash_nuevo])
        return {'idUsuario': filas[0]['p_id_usuario'], 'esAdministrador': filas[0]['p_es_administrador']}

    def verificar_credenciales(self, entrada):
        datos = validar_acceso(entrada)
        filas = self.conexiones.consultar('SELECT public.fn_usuario_login(%s) AS usuario', [datos['nombreUsuario']])
        usuario = filas[0]['usuario']
        valido = self.comparar_hash(datos['contrasena'], usuario['contrasenaHash'] if usuario else self.hash_simulado)
        if not usuario or not valido:
            return None
        self.conexiones.consultar('CALL public.sp_registrar_acceso(%s)', [usuario['idUsuario']])
        return usuario['idUsuario']

    def obtener_usuario_sesion(self, identificador):
        identificador = validar_identificador(identificador)
        return self.conexiones.consultar('SELECT public.fn_usuario_sesion(%s) AS usuario', [identificador])[0]['usuario']

    def listar_pacientes(self, id_usuario, filtros):
        datos = validar_busqueda(filtros)
        return self.conexiones.consultar('SELECT public.fn_buscar_pacientes(%s,%s,%s,%s) AS resultado',
            [id_usuario, datos['q'], datos['page'], datos['estado']])[0]['resultado']

    def obtener_paciente(self, id_usuario, identificador):
        identificador = validar_identificador(identificador)
        return self.conexiones.consultar('SELECT public.fn_obtener_paciente(%s,%s) AS paciente',
            [id_usuario, identificador])[0]['paciente']

    def guardar_paciente(self, id_usuario, identificador, entrada):
        datos = validar_persona(entrada)
        identificador = None if identificador is None else validar_identificador(identificador)
        if identificador is None:
            consulta = 'CALL public.sp_guardar_paciente(%s,NULL::integer,%s::jsonb,NULL::integer)'
            parametros = [id_usuario, json.dumps(datos, ensure_ascii=False)]
        else:
            consulta = 'CALL public.sp_guardar_paciente(%s,%s,%s::jsonb,NULL::integer)'
            parametros = [id_usuario, identificador, json.dumps(datos, ensure_ascii=False)]
        return {'idPaciente': self.conexiones.consultar(consulta, parametros)[0]['p_resultado']}

    def cambiar_estado_paciente(self, id_usuario, identificador, entrada):
        datos = validar_estado_paciente(entrada)
        identificador = validar_identificador(identificador)
        self.conexiones.consultar('CALL public.sp_cambiar_estado_paciente(%s,%s,%s)',
                                 [id_usuario, identificador, datos['activo']])
        return {'message': 'Estado actualizado.'}
