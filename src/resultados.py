def publicar_resultado(resultado, validado, autorizado):
    if type(autorizado) is not bool:
        raise TypeError('La autorización debe ser un valor booleano')
    if not autorizado:
        raise PermissionError('No tiene permiso para publicar')
    if not isinstance(resultado, str) or not resultado.strip():
        raise ValueError('El resultado no puede estar vacío')
    if type(validado) is not bool:
        raise TypeError('La validación debe ser un valor booleano')
    if not validado:
        raise ValueError('El resultado debe estar validado')
    return 'Resultado publicado correctamente'


def gestionar_publicacion(resultado, validado, autorizado):
    try:
        mensaje = publicar_resultado(resultado, validado, autorizado)
    except PermissionError as error:
        return {'publicado': False, 'estado': 403, 'mensaje': str(error)}
    except (TypeError, ValueError) as error:
        return {'publicado': False, 'estado': 400, 'mensaje': str(error)}
    return {'publicado': True, 'estado': 200, 'mensaje': mensaje}
