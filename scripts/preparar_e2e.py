"""Reinicia exclusivamente una base medilab_test* para Playwright."""
from pathlib import Path
from dotenv import load_dotenv
import psycopg


def principal():
    raiz = Path(__file__).resolve().parents[1]
    load_dotenv(raiz / '.env.test')
    with psycopg.connect() as conexion:
        nombre = conexion.execute('SELECT current_database()').fetchone()[0]
        if not nombre.startswith('medilab_test'):
            raise RuntimeError('Solo se permite reiniciar una base medilab_test*.')
        conexion.execute('TRUNCATE public."Persona",public."Usuario",public."Auditoria" RESTART IDENTITY CASCADE')
        conexion.execute((raiz / 'sql/02_procedimientos.sql').read_text(encoding='utf-8'), prepare=False)
        conexion.execute((raiz / 'sql/03_gestion.sql').read_text(encoding='utf-8'), prepare=False)
        conexion.execute((raiz / 'sql/04_perfiles.sql').read_text(encoding='utf-8'), prepare=False)
        conexion.execute((raiz / 'sql/06_imagenes.sql').read_text(encoding='utf-8'), prepare=False)
        conexion.execute((raiz / 'sql/07_referencias.sql').read_text(encoding='utf-8'), prepare=False)
        conexion.execute((raiz / 'sql/08_listados.sql').read_text(encoding='utf-8'), prepare=False)
        conexion.execute('INSERT INTO public."Persona" ("tipoDocumento","numeroDocumento",nombres,apellidos,"fechaNacimiento",sexo,direccion,telefono,correo,"creadoEn",activo) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,localtimestamp,true)',
            ['cedula', '1710034065', 'Lucía', 'Vera', '2001-04-10', 'femenino', 'Quevedo', '0991234567', 'lucia@example.test'])


if __name__ == '__main__':
    principal()
