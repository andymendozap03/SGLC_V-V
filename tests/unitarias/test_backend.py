"""Los mismos 60 escenarios y códigos de la versión Node, con unittest."""
import json
import os
from pathlib import Path
from time import perf_counter
import unittest
from src.negocio import validacion
from src.negocio.seguridad import puede, validar_secreto, revocar_sesion
from tests.dobles import ConexionesSimuladas

RAIZ = Path(__file__).resolve().parents[2]
CASOS = json.loads((RAIZ / 'tests/casos_unitarios.json').read_text(encoding='utf-8'))['casos']
RESULTADOS = []
VALIDADORES = {4: validacion.validar_persona, 5: validacion.validar_documento,
    6: validacion.validar_registro, 7: validacion.validar_acceso,
    8: validacion.validar_identificador, 9: validacion.validar_busqueda,
    10: validacion.validar_estado_paciente}
METODOS = {12: 'consultar_estado_inicial', 13: 'registrar_usuario',
    14: 'verificar_credenciales', 15: 'obtener_usuario_sesion',
    17: 'listar_pacientes', 18: 'obtener_paciente', 19: 'guardar_paciente',
    20: 'cambiar_estado_paciente'}


def campos(error):
    return list(dict.fromkeys(e['field'] for e in error.errores))


def normalizar_error(error):
    if isinstance(error, validacion.ErrorValidacion):
        return {'error': 'ErrorValidacion', 'campos': campos(error)}
    return {'error': getattr(error, 'code', type(error).__name__)}


def evaluar(caso):
    numero, entrada = int(caso['unidad'][3:]), caso['entrada']
    if numero == 1:
        return validacion.error_cedula(entrada)
    if numero == 2:
        return validacion.error_contrasena(entrada)
    if numero == 3:
        return puede(entrada['usuario'], entrada['accion'], entrada['todos'])
    if numero in VALIDADORES:
        try:
            return {'valido': True, 'datos': VALIDADORES[numero](entrada)}
        except validacion.ErrorValidacion as error:
            return {'valido': False, 'campos': campos(error)}
    if numero == 11:
        try:
            validar_secreto(entrada)
            return {'aceptado': True}
        except ValueError as error:
            return normalizar_error(error)
    if numero == 16:
        mapa = dict(entrada['mapa'])
        revocar_sesion(mapa, entrada['sesion'], entrada['ahora'])
        return [list(elemento) for elemento in mapa.items()]
    contexto = ConexionesSimuladas(**entrada['simulacion'])
    try:
        resultado = getattr(contexto.servicios(), METODOS[numero])(*entrada['parametros'])
    except Exception as error:
        # Un fallo inesperado sigue fallando: se compara su tipo con el esperado.
        resultado = normalizar_error(error)
    return {'resultado': resultado, 'consultas': contexto.consultas,
            'hashes': contexto.hashes, 'comparaciones': contexto.comparaciones}


class PruebasBackend(unittest.TestCase):
    """Cada escenario se registra como un test independiente de unittest."""


def crear_prueba(caso):
    def prueba(self):
        inicio = perf_counter()
        obtenido, estado = None, 'FALLIDO'
        try:
            obtenido = evaluar(caso)
            self.assertEqual(obtenido, caso['esperado'])
            estado = 'APROBADO'
        finally:
            RESULTADOS.append({'id': caso['id'], 'unidad': caso['unidad'], 'nombre': caso['nombre'],
                'esperado': caso['esperado'], 'obtenido': obtenido, 'estado': estado,
                'tiempoMs': (perf_counter() - inicio) * 1000})
    prueba.__doc__ = caso['id'] + ' - ' + caso['nombre']
    return prueba


for caso in CASOS:
    setattr(PruebasBackend, 'test_' + caso['id'].replace('-', '_'), crear_prueba(caso))


def tearDownModule():
    if RESULTADOS:
        destino = Path(os.getenv('SGLC_RESULTADOS', str(RAIZ / 'var/pruebas/unitarias/resultados-python.json')))
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_text(json.dumps({'total': len(RESULTADOS), 'casos': RESULTADOS},
                                     ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    unittest.main(verbosity=2)
