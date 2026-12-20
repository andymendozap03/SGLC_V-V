"""Instala rutinas sin recrear tablas ni borrar datos."""
import os
from pathlib import Path
import psycopg
from dotenv import load_dotenv


def principal():
    raiz = Path(__file__).resolve().parents[1]
    load_dotenv(raiz / '.env')
    with psycopg.connect() as conexion:
        nombre = conexion.execute('SELECT current_database()').fetchone()[0]
        if nombre != 'bdLaboratorio' and not nombre.startswith('medilab_test'):
            raise ValueError('La base destino debe ser bdLaboratorio o medilab_test*.')
        # El archivo ya contiene BEGIN/COMMIT; enviarlo como un único script.
        for archivo in ('02_procedimientos.sql', '03_gestion.sql','04_perfiles.sql','06_imagenes.sql','07_referencias.sql','08_listados.sql'):
            conexion.execute((raiz / 'sql' / archivo).read_text(encoding='utf-8'), prepare=False)
    print('Procedimientos, funciones y permisos iniciales instalados. No se ha creado ningún usuario.')


if __name__ == '__main__':
    principal()
