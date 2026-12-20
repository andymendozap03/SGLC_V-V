"""Validaciones de los módulos de gestión, independientes de HTTP y SQL."""
import re
from decimal import Decimal, InvalidOperation
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from .validacion import (CAMPOS_PERSONA, objeto, texto, opcion, rechazar,
                        validar_persona, validar_identificador, error_contrasena)

from .referencias import validar_referencias

MODULOS = ('medicos', 'examenes', 'usuarios', 'roles')


def decimal_cuatro(entrada, campo, maximo):
    valor = entrada.get(campo)
    try:
        if isinstance(valor, bool) or not isinstance(valor, (str, int, float)):
            raise ValueError()
        numero = Decimal(str(valor))
        if not numero.is_finite() or not 0 <= numero <= Decimal(str(maximo)) or numero != numero.quantize(Decimal('.0001')):
            raise ValueError()
        return format(numero, '.4f')
    except (ValueError, InvalidOperation):
        rechazar(campo, 'Usa un número positivo o cero, con hasta cuatro decimales y dentro del rango permitido.')


def booleano(entrada, campo, defecto=None):
    valor = entrada.get(campo, defecto)
    if type(valor) is not bool:
        rechazar(campo, 'Selecciona un estado válido.')
    return valor


def lista(entrada, campo, maximo=100):
    valor = entrada.get(campo, [])
    if not isinstance(valor, list) or len(valor) > maximo:
        rechazar(campo, f'Usa una lista de hasta {maximo} elementos.')
    return valor


def identificadores(entrada, campo):
    valores = [validar_identificador(v) for v in lista(entrada, campo)]
    if len(set(valores)) != len(valores):
        rechazar(campo, 'No repitas elementos.')
    return valores


def contrasena_nueva(entrada):
    valor = entrada.get('contrasena')
    mensaje = error_contrasena(valor)
    if mensaje:
        rechazar('contrasena', mensaje)
    if entrada.get('confirmarContrasena') != valor:
        rechazar('confirmarContrasena', 'Las contraseñas no coinciden.')
    return valor


def validar_gestion(modulo, entrada, nuevo=True):
    if modulo not in MODULOS:
        rechazar('', 'Módulo no válido.')
    if modulo in ('medicos', 'usuarios'):
        extras = ('comision', 'especialidades') if modulo == 'medicos' else ('nombreUsuario', 'roles', 'contrasena', 'confirmarContrasena')
        objeto(entrada, (*CAMPOS_PERSONA, *extras))
        datos = validar_persona({k: entrada.get(k, '') for k in CAMPOS_PERSONA})
        if modulo == 'medicos':
            datos['comision'] = decimal_cuatro(entrada, 'comision', 100)
            especialidades = lista(entrada, 'especialidades', 30)
            datos['especialidades'] = []
            for item in especialidades:
                objeto(item, ('idEspecialidad', 'principal'))
                datos['especialidades'].append({'idEspecialidad': validar_identificador(item.get('idEspecialidad')), 'principal': booleano(item, 'principal', False)})
            ids = [i['idEspecialidad'] for i in datos['especialidades']]
            if len(set(ids)) != len(ids) or (especialidades and sum(i['principal'] for i in datos['especialidades']) != 1):
                rechazar('especialidades', 'Elige especialidades distintas y exactamente una principal.')
        else:
            datos['nombreUsuario'] = texto(entrada, 'nombreUsuario', 50, 3).lower()
            if not re.fullmatch(r'[a-z0-9._-]+', datos['nombreUsuario']):
                rechazar('nombreUsuario', 'Usa letras, números, punto, guion o guion bajo.')
            datos['roles'] = identificadores(entrada, 'roles')
            if not datos['roles']:
                rechazar('roles', 'Asigna al menos un rol activo.')
            if nuevo:
                datos['contrasena'] = contrasena_nueva(entrada)
        return datos
    if modulo == 'roles':
        objeto(entrada, ('codigo', 'nombre', 'descripcion', 'permisos'))
        codigo = texto(entrada, 'codigo', 50).lower()
        if not re.fullmatch(r'[a-z][a-z0-9_\-]*', codigo) or (nuevo and codigo == 'administrador'):
            rechazar('codigo', 'Usa un código único con letras, números, guion o guion bajo.')
        return {'codigo': codigo, 'nombre': texto(entrada, 'nombre', 150), 'descripcion': texto(entrada, 'descripcion', 2000, 0, True), 'permisos': identificadores(entrada, 'permisos')}
    objeto(entrada, ('codigo', 'nombre', 'idCategoriaExamen', 'indicaciones', 'precioActual', 'parametros'))
    datos = {'codigo': texto(entrada, 'codigo', 50), 'nombre': texto(entrada, 'nombre', 150), 'idCategoriaExamen': validar_identificador(entrada.get('idCategoriaExamen')), 'indicaciones': texto(entrada, 'indicaciones', 5000, 0, True), 'precioActual': decimal_cuatro(entrada, 'precioActual', '9999999999.9999'), 'parametros': []}
    for indice, item in enumerate(lista(entrada, 'parametros')):
        objeto(item, ('idParametroExamen', 'nombre', 'tipoValor', 'unidad', 'referenciaTexto', 'obligatorio', 'activo', 'referencias'))
        datos['parametros'].append({'idParametroExamen': validar_identificador(item['idParametroExamen']) if item.get('idParametroExamen') else None, 'nombre': texto(item, 'nombre', 150), 'tipoValor': opcion(item, 'tipoValor', ('numerico', 'texto')), 'unidad': texto(item, 'unidad', 40, 0, True), 'referenciaTexto': texto(item, 'referenciaTexto', 300, 0, True), 'obligatorio': booleano(item, 'obligatorio', True), 'activo': booleano(item, 'activo', True), 'posicion': indice + 1})
        if 'referencias' in item:
            datos['parametros'][-1]['referencias'] = validar_referencias(item['referencias'], datos['parametros'][-1]['tipoValor'], datos['parametros'][-1]['unidad'])
    ids = [p['idParametroExamen'] for p in datos['parametros'] if p['idParametroExamen']]
    if len(ids) != len(set(ids)):
        rechazar('parametros', 'No repitas parámetros.')
    return datos


def validar_laboratorio(entrada):
    objeto(entrada, ('nombre', 'ruc', 'direccion', 'telefono', 'correo', 'zonaHoraria'))
    datos = {k: texto(entrada, k, n, 0 if k in ('telefono', 'correo') else 1, k in ('telefono', 'correo')) for k, n in [('nombre', 150), ('ruc', 13), ('direccion', 250), ('telefono', 25), ('correo', 254), ('zonaHoraria', 80)]}
    if not re.fullmatch(r'[0-9]{10}001', datos['ruc']):
        rechazar('ruc', 'El RUC debe tener 13 dígitos y terminar en 001.')
    if datos['correo'] and not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', datos['correo']):
        rechazar('correo', 'Ingresa un correo válido.')
    try:
        ZoneInfo(datos['zonaHoraria'])
    except (ZoneInfoNotFoundError, ValueError):
        rechazar('zonaHoraria', 'Selecciona una zona horaria válida.')
    return datos
