"""Configuración y evaluación de referencias; sin interpretar valores clínicos."""
import json
import re
from datetime import date
from decimal import Decimal, InvalidOperation
from .validacion import objeto, texto, opcion, validar_identificador, rechazar

TIPOS_REFERENCIA = ('intervalo', 'decision', 'critico')
CONDICIONES = ('embarazo', 'ayuno', 'edadGestacionalDesde', 'edadGestacionalHasta')


def decimal_referencia(valor, campo):
    if valor is None or valor == '':
        return None
    try:
        if isinstance(valor, bool) or not isinstance(valor, (str, int, float)):
            raise ValueError()
        numero = Decimal(str(valor))
        if not numero.is_finite() or abs(numero) > Decimal('999999999999.9999') or numero != numero.quantize(Decimal('.0001')):
            raise ValueError()
        return format(numero, '.4f')
    except (ValueError, InvalidOperation):
        rechazar(campo, 'Usa un número finito con hasta cuatro decimales dentro del rango permitido.')


def entero_opcional(valor, campo, maximo=60000):
    if valor is None or valor == '':
        return None
    if type(valor) is not int or not 0 <= valor <= maximo:
        rechazar(campo, f'Usa un entero entre 0 y {maximo}.')
    return valor


def fecha_opcional(valor, campo):
    if valor is None or valor == '':
        return None
    try:
        if not isinstance(valor, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', valor):
            raise ValueError()
        return date.fromisoformat(valor).isoformat()
    except ValueError:
        rechazar(campo, 'Ingresa una fecha válida con formato AAAA-MM-DD.')


def condiciones_referencia(entrada, contexto=False):
    claves = ('embarazo', 'ayuno', 'edadGestacionalSemanas') if contexto else CONDICIONES
    objeto(entrada, claves)
    datos = {}
    for clave, valor in entrada.items():
        if clave in ('embarazo', 'ayuno'):
            if type(valor) is not bool:
                rechazar(clave, 'La condición debe ser un valor booleano.')
            datos[clave] = valor
        else:
            numero = decimal_referencia(valor, clave)
            if numero is None or not Decimal('0') <= Decimal(numero) <= Decimal('60'):
                rechazar(clave, 'La edad gestacional debe estar entre 0 y 60 semanas.')
            datos[clave] = numero
    if 'edadGestacionalDesde' in datos and 'edadGestacionalHasta' in datos and Decimal(datos['edadGestacionalDesde']) >= Decimal(datos['edadGestacionalHasta']):
        rechazar('condiciones', 'El inicio gestacional debe ser menor que el final exclusivo.')
    if not contexto and any(k.startswith('edadGestacional') for k in datos):
        if datos.get('embarazo') is False:
            rechazar('condiciones', 'Una edad gestacional no corresponde a una condición sin embarazo.')
        datos['embarazo'] = True
    return datos


def validar_referencias(entrada, tipo_valor, unidad):
    if not isinstance(entrada, list) or len(entrada) > 100:
        rechazar('referencias', 'Configura hasta cien referencias por parámetro.')
    resultado, ids, criterios = [], set(), set()
    campos = ('idReferenciaParametro', 'sexoAplicable', 'edadDesde', 'edadHasta', 'unidadEdad',
              'limiteInferior', 'limiteSuperior', 'incluyeInferior', 'incluyeSuperior',
              'referenciaTexto', 'vigenteDesde', 'vigenteHasta', 'fuente', 'unidad',
              'metodo', 'tipoMuestra', 'condiciones', 'tipoReferencia')
    for item in entrada:
        objeto(item, campos)
        datos = {k: texto(item, k, n, 0, True) for k, n in (
            ('referenciaTexto', 1000), ('metodo', 150), ('tipoMuestra', 100))}
        datos['fuente'] = texto(item, 'fuente', 500)
        datos['sexoAplicable'] = opcion(item, 'sexoAplicable', ('ambos', 'masculino', 'femenino'), 'ambos')
        datos['tipoReferencia'] = opcion(item, 'tipoReferencia', TIPOS_REFERENCIA, 'intervalo')
        datos['unidadEdad'] = opcion(item, 'unidadEdad', ('dias', 'meses', 'anios'), 'anios')
        for campo in ('edadDesde', 'edadHasta'):
            datos[campo] = entero_opcional(item.get(campo), campo)
        if datos['edadDesde'] is not None and datos['edadHasta'] is not None and datos['edadDesde'] >= datos['edadHasta']:
            rechazar('referencias', 'La edad inicial debe ser menor que la edad final exclusiva.')
        for campo in ('limiteInferior', 'limiteSuperior'):
            datos[campo] = decimal_referencia(item.get(campo), campo)
        for campo in ('incluyeInferior', 'incluyeSuperior'):
            datos[campo] = item.get(campo, True)
            if type(datos[campo]) is not bool:
                rechazar(campo, 'La inclusión del límite debe ser booleana.')
        inferior, superior = datos['limiteInferior'], datos['limiteSuperior']
        if inferior is not None and superior is not None:
            if Decimal(inferior) > Decimal(superior) or (Decimal(inferior) == Decimal(superior) and not (datos['incluyeInferior'] and datos['incluyeSuperior'])):
                rechazar('referencias', 'Los límites no forman un intervalo válido.')
        if tipo_valor == 'texto':
            if inferior is not None or superior is not None or not datos['referenciaTexto']:
                rechazar('referencias', 'Una referencia de texto necesita texto y no utiliza límites numéricos.')
        elif inferior is None and superior is None:
            rechazar('referencias', 'La referencia numérica necesita al menos un límite.')
        datos['unidad'] = texto({'unidad': item.get('unidad', unidad)}, 'unidad', 40, 0, True)
        for campo in ('vigenteDesde', 'vigenteHasta'):
            datos[campo] = fecha_opcional(item.get(campo), campo)
        if datos['vigenteDesde'] and datos['vigenteHasta'] and datos['vigenteDesde'] >= datos['vigenteHasta']:
            rechazar('referencias', 'La vigencia inicial debe ser anterior al final exclusivo.')
        datos['condiciones'] = condiciones_referencia(item.get('condiciones', {}))
        if item.get('idReferenciaParametro') is not None:
            identificador = validar_identificador(item['idReferenciaParametro'])
            if identificador in ids:
                rechazar('referencias', 'No repitas identificadores de referencias.')
            ids.add(identificador)
            datos['idReferenciaParametro'] = identificador
        criterio = {k: v for k, v in datos.items() if k not in ('idReferenciaParametro', 'limiteInferior', 'limiteSuperior', 'incluyeInferior', 'incluyeSuperior', 'referenciaTexto', 'fuente')}
        huella = json.dumps(criterio, sort_keys=True)
        if huella in criterios:
            rechazar('referencias', 'Hay dos referencias con los mismos criterios de aplicación.')
        criterios.add(huella)
        resultado.append(datos)
    return resultado


def validar_evaluacion(entrada):
    objeto(entrada, ('fechaNacimiento', 'fechaMuestra', 'sexo', 'unidad', 'metodo', 'tipoMuestra', 'contexto', 'tipoReferencia'))
    datos = {}
    for campo in ('fechaNacimiento', 'fechaMuestra'):
        datos[campo] = fecha_opcional(entrada.get(campo), campo)
        if datos[campo] is None:
            rechazar(campo, 'Esta fecha es obligatoria.')
    if datos['fechaNacimiento'] > datos['fechaMuestra']:
        rechazar('fechaMuestra', 'La muestra no puede ser anterior al nacimiento.')
    datos['sexo'] = opcion(entrada, 'sexo', ('masculino', 'femenino'))
    datos['tipoReferencia'] = opcion(entrada, 'tipoReferencia', TIPOS_REFERENCIA, 'intervalo')
    for campo, n in (('unidad', 40), ('metodo', 150), ('tipoMuestra', 100)):
        datos[campo] = texto(entrada, campo, n, 0, True)
    datos['contexto'] = condiciones_referencia(entrada.get('contexto', {}), contexto=True)
    return datos
