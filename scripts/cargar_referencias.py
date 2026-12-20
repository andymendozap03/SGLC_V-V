"""Carga las referencias identificadas por fuente sin reemplazar configuraciones existentes."""
from pathlib import Path
import json
import psycopg
from psycopg.types.json import Jsonb
from dotenv import load_dotenv

def principal():
 raiz=Path(__file__).resolve().parents[1];load_dotenv(raiz/'.env')
 with psycopg.connect() as c:
  nombre=c.execute('SELECT current_database()').fetchone()[0]
  if nombre!='bdLaboratorio' and not nombre.startswith('medilab_test'):raise RuntimeError('Base de destino no permitida.')
  usuario=c.execute("SELECT \"idUsuario\" FROM public.\"Usuario\" WHERE public.fn_autorizado(\"idUsuario\",'examenes','editar') ORDER BY \"idUsuario\" LIMIT 1").fetchone()
  if not usuario:raise RuntimeError('Se necesita una cuenta autorizada para configurar exámenes.')
  c.execute((raiz/'sql/10_carga_referencias.sql').read_text(encoding='utf-8'),prepare=False)
  datos=json.loads((raiz/'sql/datos_referencias.json').read_text(encoding='utf-8'))
  resultado=c.execute('CALL public.sp_cargar_referencias_catalogo(%s,%s,NULL::integer)',[usuario[0],Jsonb(datos)]).fetchone()[0]
 print('Referencias agregadas:',resultado)

if __name__=='__main__':principal()
