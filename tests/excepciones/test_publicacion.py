"""Cinco escenarios excepcionales del componente de publicación de resultados."""
import pytest
from src.negocio.resultados import publicar_resultado, gestionar_publicacion


def test_TC_PUBLICAR_01_resultado_ausente():
    with pytest.raises(ValueError, match='El resultado no puede estar vacío'):
        publicar_resultado(None, True, True)
    respuesta = gestionar_publicacion(None, True, True)
    assert respuesta == {
        'publicado': False, 'estado': 400,
        'mensaje': 'El resultado no puede estar vacío'
    }


def test_TC_PUBLICAR_02_autorizacion_textual():
    with pytest.raises(TypeError, match='La autorización debe ser un valor booleano'):
        publicar_resultado('Glucosa: 95 mg/dL', True, 'False')
    respuesta = gestionar_publicacion('Glucosa: 95 mg/dL', True, 'False')
    assert respuesta == {
        'publicado': False, 'estado': 400,
        'mensaje': 'La autorización debe ser un valor booleano'
    }


def test_TC_PUBLICAR_03_validacion_textual():
    with pytest.raises(TypeError, match='La validación debe ser un valor booleano'):
        publicar_resultado('Glucosa: 95 mg/dL', 'False', True)
    respuesta = gestionar_publicacion('Glucosa: 95 mg/dL', 'False', True)
    assert respuesta == {
        'publicado': False, 'estado': 400,
        'mensaje': 'La validación debe ser un valor booleano'
    }


def test_TC_PUBLICAR_04_usuario_sin_permiso():
    with pytest.raises(PermissionError, match='No tiene permiso para publicar'):
        publicar_resultado('Glucosa: 95 mg/dL', True, False)
    respuesta = gestionar_publicacion('Glucosa: 95 mg/dL', True, False)
    assert respuesta == {
        'publicado': False, 'estado': 403,
        'mensaje': 'No tiene permiso para publicar'
    }


def test_TC_PUBLICAR_05_resultado_no_validado():
    with pytest.raises(ValueError, match='El resultado debe estar validado'):
        publicar_resultado('Glucosa: 95 mg/dL', False, True)
    respuesta = gestionar_publicacion('Glucosa: 95 mg/dL', False, True)
    assert respuesta == {
        'publicado': False, 'estado': 400,
        'mensaje': 'El resultado debe estar validado'
    }
