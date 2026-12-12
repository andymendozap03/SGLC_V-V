"""Reglas del servidor. Los nombres JSON conservan el contrato del frontend."""
import re
import unicodedata
from datetime import date


class ErrorValidacion(ValueError):
    def __init__(self, errores):
        self.errores = errores
        super().__init__('Revisa los datos del formulario.')


def rechazar(campo, mensaje):
    raise ErrorValidacion([{'field': campo, 'message': mensaje}])


def error_cedula(valor):
    if not isinstance(valor, str) or not re.fullmatch(r'[0-9]{10}', valor):
        return 'La cédula ecuatoriana debe contener exactamente 10 dígitos.'
    provincia = int(valor[:2])
    if not (1 <= provincia <= 24 or provincia == 30):
        return 'La cédula debe iniciar con un código de provincia entre 01 y 24, o 30 para el exterior.'
    if int(valor[2]) > 5 or (provincia == 30 and valor[2] not in '45'):
        return 'El tercer dígito de la cédula no es válido.'
    suma = 0
    for indice, caracter in enumerate(valor[:9]):
        digito = int(caracter) * (2 if indice % 2 == 0 else 1)
        suma += digito - 9 if digito > 9 else digito
    if (10 - suma % 10) % 10 != int(valor[9]):
        return 'La cédula no es válida: revisa los números y el dígito verificador.'
    return ''


def error_contrasena(valor):
    if not isinstance(valor, str) or len(valor) < 10:
        return 'La contraseña debe tener al menos 10 caracteres.'
    if len(valor.encode('utf-8')) > 72:
        return 'La contraseña es demasiado larga: admite hasta 72 bytes; las tildes y emojis ocupan más de uno.'
    return ''


def objeto(entrada, permitidos, estricto=True):
    if not isinstance(entrada, dict):
        rechazar('', 'Se esperaba un objeto.')
    if estricto and set(entrada) - set(permitidos):
        rechazar('', 'No se admiten campos adicionales.')
    return entrada


def texto(entrada, campo, maximo, minimo=1, opcional=False, recortar=True):
    valor = entrada.get(campo, '' if opcional else None)
    if not isinstance(valor, str):
        rechazar(campo, 'Se esperaba texto.')
    valor = valor.strip() if recortar else valor
    if not minimo <= len(valor) <= maximo:
        rechazar(campo, f'Usa entre {minimo} y {maximo} caracteres.')
    return valor


def opcion(entrada, campo, opciones, defecto=None):
    valor = entrada.get(campo, defecto)
    if valor not in opciones:
        rechazar(campo, 'Selecciona una opción válida.')
    return valor


CAMPOS_PERSONA = ('tipoDocumento', 'numeroDocumento', 'nombres', 'apellidos',
                  'fechaNacimiento', 'sexo', 'direccion', 'telefono', 'correo')


def validar_documento(entrada):
    objeto(entrada, ('tipoDocumento', 'numeroDocumento'))
    tipo = opcion(entrada, 'tipoDocumento', ('cedula', 'pasaporte', 'otro'))
    numero = texto(entrada, 'numeroDocumento', 25)
    if not all(c == '-' or unicodedata.category(c)[0] in 'LN' for c in numero):
        rechazar('numeroDocumento', 'Documento inválido')
    mensaje = error_cedula(numero) if tipo == 'cedula' else ''
    if mensaje:
        rechazar('numeroDocumento', mensaje)
    return {'tipoDocumento': tipo, 'numeroDocumento': numero}


def validar_persona(entrada):
    objeto(entrada, CAMPOS_PERSONA)
    datos = validar_documento({k: entrada.get(k) for k in ('tipoDocumento', 'numeroDocumento')})
    for campo in ('nombres', 'apellidos'):
        datos[campo] = texto(entrada, campo, 150)
    nacimiento = entrada.get('fechaNacimiento')
    try:
        if not isinstance(nacimiento, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', nacimiento):
            raise ValueError()
        fecha = date.fromisoformat(nacimiento)
        if not date(1900, 1, 1) <= fecha <= date.today():
            raise ValueError()
    except ValueError:
        rechazar('fechaNacimiento', 'La fecha de nacimiento debe ser válida y no futura')
    datos['fechaNacimiento'] = nacimiento
    datos['sexo'] = opcion(entrada, 'sexo', ('femenino', 'masculino', 'intersexual', 'no_informado'))
    datos['direccion'] = texto(entrada, 'direccion', 250, 0, True)
    datos['telefono'] = texto(entrada, 'telefono', 25, 0, True)
    if datos['telefono'] and not re.fullmatch(r'[+0-9\s()-]{5,25}', datos['telefono']):
        rechazar('telefono', 'Teléfono inválido')
    correo = texto(entrada, 'correo', 254, 0, True, recortar=False)
    # Mismo formato conservador de correo que z.email en el backend anterior.
    if correo and not re.fullmatch(r"(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+\-]@([A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}", correo):
        rechazar('correo', 'Correo inválido')
    datos['correo'] = correo
    return datos


def validar_registro(entrada):
    objeto(entrada, (*CAMPOS_PERSONA, 'nombreUsuario', 'contrasena', 'confirmarContrasena'))
    datos = validar_persona({k: v for k, v in entrada.items() if k in CAMPOS_PERSONA})
    usuario = texto(entrada, 'nombreUsuario', 50, 3)
    if not re.fullmatch(r'[a-zA-Z0-9._-]+', usuario):
        rechazar('nombreUsuario', 'Usa letras, números, punto, guion o guion bajo')
    contrasena = entrada.get('contrasena')
    mensaje = error_contrasena(contrasena)
    if mensaje:
        rechazar('contrasena', mensaje)
    if entrada.get('confirmarContrasena') != contrasena:
        rechazar('confirmarContrasena', 'Las contraseñas no coinciden')
    return {**datos, 'nombreUsuario': usuario.lower(), 'contrasena': contrasena,
            'confirmarContrasena': contrasena}


def validar_acceso(entrada):
    objeto(entrada, ('nombreUsuario', 'contrasena'))
    return {'nombreUsuario': texto(entrada, 'nombreUsuario', 50).lower(),
            'contrasena': texto(entrada, 'contrasena', 200, recortar=False)}


def validar_identificador(valor):
    return entero(valor, '', 1, 2147483647)


def entero(valor, campo, minimo, maximo):
    try:
        if isinstance(valor, bool) or valor is None:
            raise ValueError()
        numero = float(valor)
        if not minimo <= numero <= maximo or not numero.is_integer():
            raise ValueError()
        return int(numero)
    except (ValueError, TypeError, OverflowError):
        rechazar(campo, 'Se esperaba un entero dentro del rango permitido.')


def validar_busqueda(entrada):
    objeto(entrada, ('q', 'page', 'estado'), estricto=False)
    return {'q': texto(entrada, 'q', 100, 0, True),
            'page': entero(entrada.get('page', 1), 'page', 1, 100000),
            'estado': opcion(entrada, 'estado', ('todos', 'activos', 'inactivos'), 'todos')}


def validar_estado_paciente(entrada):
    objeto(entrada, ('activo',))
    if type(entrada.get('activo')) is not bool:
        rechazar('activo', 'El estado debe ser booleano.')
    return {'activo': entrada['activo']}
