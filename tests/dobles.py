"""Dobles de persistencia: registran operación y parámetros, sin ejecutar SQL."""
import json
import re
from src.negocio.servicios import Servicios


class ErrorPersistencia(Exception):
    def __init__(self, codigo):
        self.code = codigo
        super().__init__('Fallo de persistencia simulado')


class ConexionesSimuladas:
    def __init__(self, **opciones):
        self.opciones = opciones
        self.consultas = []
        self.hashes = []
        self.comparaciones = []

    def consultar(self, consulta, parametros=None):
        coincidencia = re.search(r'public\.(\w+)', consulta)
        operacion = coincidencia[1] if coincidencia else 'existeUsuario'
        parametros = [json.loads(v) if isinstance(v, str) and v.startswith('{') else v
                      for v in (parametros or [])]
        self.consultas.append({'operacion': operacion, 'parametros': parametros})
        opciones = self.opciones
        if opciones.get('errorConsulta'):
            raise ErrorPersistencia(opciones['errorConsulta'])
        respuestas = {
            'fn_sistema_configurado': [{'configured': opciones.get('configurado', False)}],
            'sp_registrar_usuario': [{'p_id_usuario': 7, 'p_es_administrador': opciones.get('administrador', True)}],
            'fn_usuario_login': [{'usuario': opciones.get('usuario', {'idUsuario': 7, 'contrasenaHash': 'HASH_USUARIO'})}],
            'sp_registrar_acceso': [],
            'fn_usuario_sesion': [{'usuario': opciones.get('sesion', {'idUsuario': 7, 'nombreUsuario': 'ana', 'permisos': []})}],
            'fn_buscar_pacientes': [{'resultado': opciones.get('lista', {'pacientes': [], 'total': 0})}],
            'fn_obtener_paciente': [{'paciente': opciones.get('paciente', {'idPaciente': 25, 'nombres': 'Ana'})}],
            'sp_guardar_paciente': [{'p_resultado': 25}], 'sp_cambiar_estado_paciente': [],
            'fn_persona_por_documento': [{'persona': opciones.get('persona')}]
        }
        if operacion not in respuestas:
            raise AssertionError(f'Consulta inesperada: {operacion}')
        return respuestas[operacion]

    def generar_hash(self, valor, costo):
        self.hashes.append({'valor': valor, 'costo': costo})
        return 'HASH_PRUEBA'

    def comparar_hash(self, valor, hash_guardado):
        self.comparaciones.append({'valor': valor, 'hash': hash_guardado})
        return self.opciones.get('coincide', True)

    def servicios(self):
        return Servicios(self, self.generar_hash, self.comparar_hash, 'HASH_FICTICIO')
