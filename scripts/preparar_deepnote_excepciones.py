"""Genera el material de Deepnote a partir del código del proyecto."""
import ast
import json
from pathlib import Path


def preparar(raiz):
    raiz = Path(raiz)
    componente = (raiz / 'src/negocio/resultados.py').read_text(encoding='utf-8')
    referencia = (raiz / 'tests/excepciones/version_inicial.py').read_text(encoding='utf-8')
    pruebas = (raiz / 'tests/excepciones/test_publicacion.py').read_text(encoding='utf-8')
    pruebas = pruebas.replace('from src.negocio.resultados import', 'from publicacion_sglc import')
    antes = (raiz / 'tests/excepciones/comparacion_antes.py').read_text(encoding='utf-8')
    antes = antes.replace('from tests.excepciones.version_inicial import', 'from referencia_sglc import')
    bloques = []
    def agregar(tipo, contenido, clave):
        bloques.append({'type': tipo, 'content': contenido, 'clave': clave})
    def h1(titulo, clave):
        agregar('text-cell-h1', titulo, clave)
    h1('SGLC: identificación, manejo y comprobación de excepciones', 'titulo')
    agregar('markdown', 'Trabajo grupal sobre la publicación de resultados del Sistema de Gestión de Laboratorio Clínico (SGLC), con cinco escenarios excepcionales y pruebas automatizadas. Los datos son ficticios.', 'contexto')
    h1('1. Entorno de ejecución', 'h1_entorno')
    agregar('code', '%pip install -q pytest==9.2.0', 'instalacion')
    agregar('code', "import platform\nimport pytest\nfrom pathlib import Path\nPath('evidencias_sglc').mkdir(exist_ok=True)\nprint('Python:', platform.python_version())\nprint('pytest:', pytest.__version__)", 'entorno')
    h1('2. Componente inicial y comparación antes de la corrección', 'h1_antes')
    agregar('markdown', 'Los dos criterios siguientes comprueban que los indicadores de la versión inicial sean booleanos: fallan en esta versión porque el texto "False" es una cadena no vacía y se evalúa como verdadero. Se conserva el fallo como evidencia del defecto.', 'explicacion_antes')
    agregar('code', '%%writefile referencia_sglc.py\n' + referencia, 'fuente_antes')
    agregar('code', '%%writefile comparacion_antes_sglc.py\n' + antes, 'pruebas_antes')
    agregar('code', '!python -m pytest comparacion_antes_sglc.py -v --tb=line --color=no', 'ejecucion_antes')
    h1('3. Manejo de excepciones implementado', 'h1_componente')
    agregar('code', '%%writefile publicacion_sglc.py\n' + componente, 'fuente_final')
    agregar('code', "from publicacion_sglc import gestionar_publicacion\ncasos_controlados = [\n    ('EX-PUBLICAR-01', None, True, True),\n    ('EX-PUBLICAR-02', 'Glucosa: 95 mg/dL', True, 'False'),\n    ('EX-PUBLICAR-03', 'Glucosa: 95 mg/dL', 'False', True),\n    ('EX-PUBLICAR-04', 'Glucosa: 95 mg/dL', True, False),\n    ('EX-PUBLICAR-05', 'Glucosa: 95 mg/dL', False, True),\n]\nfor identificador, resultado, validado, autorizado in casos_controlados:\n    print(identificador, gestionar_publicacion(resultado, validado, autorizado))", 'manejo_controlado')
    h1('4. Código de las cinco pruebas automatizadas', 'h1_pruebas')
    agregar('code', '%%writefile test_excepciones_sglc.py\n' + pruebas, 'fuente_pruebas')
    arbol = ast.parse(pruebas)
    funciones = [n.name for n in arbol.body if isinstance(n, ast.FunctionDef) and n.name.startswith('test_')]
    nombres = ['Resultado ausente', 'Autorización enviada como texto', 'Validación enviada como texto', 'Usuario sin permiso', 'Resultado sin validar']
    for indice, (funcion, nombre) in enumerate(zip(funciones, nombres), 1):
        identificador = f'TC-PUBLICAR-{indice:02}'
        h1(f'{identificador}. {nombre}', f'h1_caso_{indice}')
        agregar('code', f'!python -m pytest test_excepciones_sglc.py::{funcion} -v --tb=line --color=no', f'caso_{indice}')
    h1('5. Comparación posterior: autorización y validación textuales', 'h1_despues')
    agregar('code', '!python -m pytest test_excepciones_sglc.py -k "autorizacion_textual or validacion_textual" -v --tb=line --color=no', 'ejecucion_despues')
    h1('6. Resultado general de las pruebas automatizadas', 'h1_general')
    agregar('code', '!python -m pytest test_excepciones_sglc.py -v --tb=line --color=no --junitxml=evidencias_sglc/general.xml', 'general')
    return {'bloques': bloques, 'funciones': funciones}


if __name__ == '__main__':
    raiz = Path(__file__).resolve().parents[1]
    material = preparar(raiz)
    carpeta_salida = raiz / 'var/pruebas/deepnote'
    carpeta_salida.mkdir(parents=True, exist_ok=True)
    destino = carpeta_salida / 'material_deepnote.json'
    destino.write_text(json.dumps(material, ensure_ascii=False, indent=2), encoding='utf-8')
    celdas = [{'cell_type': 'code' if b['type'] == 'code' else 'markdown', 'metadata': {},
        'source': b['content'] if b['type'] != 'text-cell-h1' else '# ' + b['content'],
        **({'outputs': [], 'execution_count': None} if b['type'] == 'code' else {})}
        for b in material['bloques']]
    (carpeta_salida / 'SGLC_Excepciones.ipynb').write_text(json.dumps({
        'nbformat': 4, 'nbformat_minor': 5, 'metadata': {'kernelspec': {'name': 'python3', 'display_name': 'Python 3', 'language': 'python'}},
        'cells': celdas}, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(material, ensure_ascii=False))
