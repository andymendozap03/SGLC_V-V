"""Punto de entrada: python -m src.server."""
import os
from pathlib import Path
import uvicorn
from dotenv import load_dotenv
from .app import crear_aplicacion
from .datos.db import GrupoConexiones


def principal():
    load_dotenv(Path(__file__).resolve().parents[1] / '.env')
    puerto = int(os.getenv('PORT', '3000'))
    aplicacion = crear_aplicacion(GrupoConexiones(), os.getenv('JWT_SECRET'),
        origen=os.getenv('APP_ORIGIN', f'http://localhost:{puerto}'),
        produccion=os.getenv('APP_ENV', os.getenv('NODE_ENV')) == 'production',
        cerrar_conexiones=True, carpeta_imagenes=os.getenv('SGLC_MEDIA_DIR'))
    uvicorn.run(aplicacion, host=os.getenv('HOST', '127.0.0.1'), port=puerto, workers=1)


if __name__ == '__main__':
    principal()
