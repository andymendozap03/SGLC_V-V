"""Criterios de aceptación aplicados a la versión inicial: deben revelar dos fallos."""
import pytest
from tests.excepciones.version_inicial import publicar_resultado


def test_TC_PUBLICAR_02_autorizacion_textual():
    with pytest.raises(TypeError, match='La autorización debe ser un valor booleano'):
        publicar_resultado('Glucosa: 95 mg/dL', True, 'False')


def test_TC_PUBLICAR_03_validacion_textual():
    with pytest.raises(TypeError, match='La validación debe ser un valor booleano'):
        publicar_resultado('Glucosa: 95 mg/dL', 'False', True)
