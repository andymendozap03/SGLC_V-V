"""Carga el catálogo de exámenes mediante el procedimiento de PostgreSQL."""
from pathlib import Path
import psycopg
from dotenv import load_dotenv


def principal():
    raiz = Path(__file__).resolve().parents[1]
    load_dotenv(raiz / '.env')
    with psycopg.connect(autocommit=True) as conexion:
        nombre = conexion.execute('SELECT current_database()').fetchone()[0]
        if nombre != 'bdLaboratorio' and not nombre.startswith('medilab_test'):
            raise ValueError('La base destino debe ser bdLaboratorio o medilab_test*.')
        cursor = conexion.execute((raiz / 'sql/05_catalogo_examenes.sql').read_text(encoding='utf-8'), prepare=False)
        while True:
            if cursor.description:
                print(cursor.fetchone()[0])
            if not cursor.nextset():
                break
    print('Catálogo importado. Los registros existentes conservan su configuración.')


if __name__ == '__main__':
    principal()
