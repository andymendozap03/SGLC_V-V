"""Copia imágenes locales a PostgreSQL sin reemplazar imágenes ya guardadas."""
import os
from pathlib import Path
import psycopg
from dotenv import load_dotenv


def principal():
    raiz=Path(__file__).resolve().parents[1]
    load_dotenv(raiz/'.env')
    carpeta=Path(os.getenv('SGLC_MEDIA_DIR') or raiz/'var/imagenes')
    total=0
    with psycopg.connect() as conexion:
        nombre=conexion.execute('SELECT current_database()').fetchone()[0]
        if nombre!='bdLaboratorio' and not nombre.startswith('medilab_test'):
            raise RuntimeError('Base de destino no válida.')
        for usuario,persona in conexion.execute('SELECT "idUsuario","idPersona" FROM public."Usuario" WHERE "fotoPerfil" IS NULL AND activo').fetchall():
            archivo=carpeta/f'perfil-{persona}.png'
            if archivo.is_file():
                conexion.execute('CALL public.sp_guardar_imagen(%s,%s,%s,%s)',[usuario,'perfil',usuario,archivo.read_bytes()])
                total+=1
        administrador=conexion.execute("SELECT \"idUsuario\" FROM public.\"Usuario\" WHERE public.fn_autorizado(\"idUsuario\",'laboratorio','editar') ORDER BY \"idUsuario\" LIMIT 1").fetchone()
        if administrador:
            for (laboratorio,) in conexion.execute('SELECT "idLaboratorio" FROM public."Laboratorio" WHERE logo IS NULL').fetchall():
                archivo=carpeta/f'laboratorio-{laboratorio}.png'
                if archivo.is_file():
                    conexion.execute('CALL public.sp_guardar_imagen(%s,%s,%s,%s)',[administrador[0],'laboratorio',laboratorio,archivo.read_bytes()])
                    total+=1
    print(f'Imágenes copiadas a PostgreSQL: {total}. Los archivos originales se conservaron.')


if __name__=='__main__':
    principal()
