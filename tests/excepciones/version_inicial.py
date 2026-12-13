def publicar_resultado(resultado, validado, autorizado):
    if not autorizado:
        raise PermissionError('No tiene permiso para publicar')
    if not isinstance(resultado, str) or not resultado.strip():
        raise ValueError('El resultado no puede estar vacío')
    if not validado:
        raise ValueError('El resultado debe estar validado')
    return 'Resultado publicado correctamente'
