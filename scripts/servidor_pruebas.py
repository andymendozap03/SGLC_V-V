"""Arranque de Playwright con configuración de pruebas obligatoria."""
import os
from pathlib import Path
from dotenv import dotenv_values
from src.server import principal

if __name__ == '__main__':
    datos = dotenv_values(Path(__file__).resolve().parents[1] / '.env.test')
    if not datos.get('PGDATABASE', '').startswith('medilab_test'):
        raise RuntimeError('Playwright requiere una base medilab_test* en .env.test.')
    os.environ.update({k: v for k, v in datos.items() if v is not None})
    os.environ['SGLC_MEDIA_DIR'] = str(Path(__file__).resolve().parents[1] / 'var/pruebas')
    principal()
