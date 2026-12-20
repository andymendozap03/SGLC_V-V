"""Ejecuta unittest únicamente con la configuración aislada .env.test."""
import os
import unittest
from pathlib import Path
from dotenv import dotenv_values


def principal():
    datos = dotenv_values(Path(__file__).resolve().parents[1] / '.env.test')
    if not datos.get('PGDATABASE', '').startswith('medilab_test'):
        raise RuntimeError('Configura .env.test con una base aislada medilab_test*.')
    os.environ.update({k: v for k, v in datos.items() if v is not None})
    os.environ['SGLC_INTEGRACION'] = '1'
    pruebas = unittest.defaultTestLoader.loadTestsFromNames(['tests.integracion.test_postgresql','tests.integracion.test_gestion','tests.integracion.test_perfiles','tests.integracion.test_catalogo','tests.integracion.test_referencias'])
    resultado = unittest.TextTestRunner(verbosity=2).run(pruebas)
    raise SystemExit(0 if resultado.wasSuccessful() else 1)


if __name__ == '__main__':
    principal()
