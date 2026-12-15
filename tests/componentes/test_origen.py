"""Regresión del acceso local por localhost y por 127.0.0.1."""
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from src.app import crear_aplicacion
from src.negocio.seguridad import origen_permitido
from tests.dobles import ConexionesSimuladas


class PruebasOrigen(unittest.TestCase):
    def test_alias_local_solo_en_desarrollo(self):
        configurado = 'http://localhost:3000'
        for recibido in ('http://localhost:3000', 'http://127.0.0.1:3000', 'http://[::1]:3000'):
            with self.subTest(origen=recibido):
                self.assertTrue(origen_permitido(recibido, configurado))
        self.assertFalse(origen_permitido('http://127.0.0.1:3000', configurado, produccion=True))
        self.assertTrue(origen_permitido(configurado, configurado, produccion=True))

    def test_rechaza_otro_sitio_puerto_y_origen_invalido(self):
        for recibido in (None, 'null', 'http://localhost:3100', 'https://localhost:3000',
                         'http://localhost.ejemplo.com:3000', 'http://otro.example:3000',
                         'http://usuario@localhost:3000', 'http://localhost:3000/ruta'):
            with self.subTest(origen=recibido):
                self.assertFalse(origen_permitido(recibido, 'http://localhost:3000'))

    def test_login_por_ip_y_rechazo_de_sitio_ajeno(self):
        conexiones = ConexionesSimuladas()
        with patch('src.app.generar_hash', return_value='HASH_PRUEBA'), patch('src.app.comparar_hash', return_value=True):
            aplicacion = crear_aplicacion(conexiones, 'secreto-de-pruebas-locales-de-al-menos-32-caracteres', limitar_intentos=False)
        with TestClient(aplicacion) as cliente:
            datos = {'nombreUsuario': 'ana', 'contrasena': 'Mi clave!2026'}
            for origen in ('http://localhost:3000', 'http://127.0.0.1:3000'):
                with self.subTest(origen=origen):
                    self.assertEqual(cliente.post('/api/auth/login', json=datos,
                        headers={'Origin': origen}).status_code, 200)
            self.assertEqual(cliente.post('/api/auth/login', json=datos,
                headers={'Origin': 'http://otro.example:3000'}).status_code, 403)
