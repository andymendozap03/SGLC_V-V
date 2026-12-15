"""Contrato de errores de validación compartido por las capas del sistema."""
class ErrorValidacion(ValueError):
    def __init__(self, errores):
        self.errores = errores
        super().__init__('Revisa los datos del formulario.')


def rechazar(campo, mensaje):
    raise ErrorValidacion([{'field': campo, 'message': mensaje}])
