"""Imágenes normalizadas: rutas internas fijas, sin archivos ejecutables."""
import base64
import binascii
from io import BytesIO
from pathlib import Path
from uuid import uuid4
from PIL import Image, UnidentifiedImageError
from ..dominio.validacion import rechazar


class AlmacenImagenes:
    def __init__(self, raiz):
        self.raiz = Path(raiz)

    def ruta(self, clase, identificador):
        if clase not in ('perfil', 'laboratorio') or type(identificador) is not int or identificador < 1:
            raise ValueError('Ruta de imagen no válida.')
        return self.raiz / f'{clase}-{identificador}.png'

    def guardar(self, clase, identificador, valor):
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
        self.raiz.mkdir(parents=True, exist_ok=True)
        destino = self.ruta(clase, identificador)
        temporal = destino.with_suffix('.' + uuid4().hex + '.tmp')
        temporal.write_bytes(salida.getvalue())
        temporal.replace(destino)
        return {'message': 'Imagen actualizada.'}
