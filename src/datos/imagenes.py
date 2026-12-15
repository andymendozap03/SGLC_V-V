"""Imágenes PNG almacenadas en PostgreSQL mediante funciones y procedimientos."""
import base64
import binascii
from io import BytesIO
from PIL import Image, UnidentifiedImageError
from ..errores import rechazar


class AlmacenImagenes:
    def __init__(self, conexiones):
        self.conexiones = conexiones

    @staticmethod
    def validar_destino(clase, identificador):
        if clase not in ('perfil', 'laboratorio') or type(identificador) is not int or identificador < 1:
            raise ValueError('Destino de imagen no válido.')

    def obtener(self, clase, identificador, usuario=None):
        self.validar_destino(clase, identificador)
        datos = self.conexiones.consultar(
            'SELECT public.fn_imagen(%s,%s,%s) AS imagen', [clase, identificador, usuario])[0]['imagen']
        return bytes(datos) if datos is not None else None

    def guardar(self, clase, identificador, valor, usuario):
        self.validar_destino(clase, identificador)
        if not isinstance(valor, str) or len(valor) > 2800000:
            rechazar('imagen', 'La imagen debe ocupar como máximo 2 MB.')
        try:
            cabecera, contenido = valor.split(',', 1)
            if cabecera not in ('data:image/png;base64', 'data:image/jpeg;base64', 'data:image/webp;base64'):
                raise ValueError()
            datos = base64.b64decode(contenido, validate=True)
            if len(datos) > 2 * 1024 * 1024:
                raise ValueError()
            with Image.open(BytesIO(datos)) as imagen:
                if imagen.width * imagen.height > 16000000 or imagen.format not in ('PNG', 'JPEG', 'WEBP'):
                    raise ValueError()
                imagen.load()
                normalizada = imagen.convert('RGBA')
                normalizada.thumbnail((512, 512) if clase == 'perfil' else (1024, 1024))
                salida = BytesIO()
                normalizada.save(salida, format='PNG')
        except (ValueError, binascii.Error, OSError, UnidentifiedImageError, Image.DecompressionBombError):
            rechazar('imagen', 'Usa una imagen PNG, JPG o WebP válida, de hasta 2 MB y 16 megapíxeles.')
        datos = salida.getvalue()
        if len(datos) > 2 * 1024 * 1024:
            rechazar('imagen', 'La imagen normalizada supera 2 MB. Usa una imagen más pequeña.')
        self.conexiones.consultar('CALL public.sp_guardar_imagen(%s,%s,%s,%s)',
                                 [usuario, clase, identificador, datos])
        return {'message': 'Imagen actualizada.'}
