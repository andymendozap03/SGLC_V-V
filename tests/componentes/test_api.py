"""Regresión del contrato HTTP, sesiones y permisos; no requiere PostgreSQL."""
import json
from unittest.mock import patch
import bcrypt
import unittest
from contextlib import contextmanager
from fastapi.testclient import TestClient
from src.app import crear_aplicacion
from src.negocio.seguridad import comparar_hash
from tests.dobles import ConexionesSimuladas
SECRETO = 'secreto-exclusivo-de-pruebas-de-al-menos-32-caracteres'
ORIGEN = 'http://localhost:3000'
PERSONA = {'tipoDocumento': 'cedula', 'numeroDocumento': '1710034065', 'nombres': 'Ana', 'apellidos': 'Mendoza', 'fechaNacimiento': '2000-02-29', 'sexo': 'femenino', 'direccion': 'Quevedo', 'telefono': '0991234567', 'correo': 'ana@example.test'}
REGISTRO = {**PERSONA, 'nombreUsuario': 'ANA', 'contrasena': 'Mi clave!2026', 'confirmarContrasena': 'Mi clave!2026'}
USUARIO = {'idUsuario': 7, 'nombreUsuario': 'ana', 'permisos': [{'modulo': 'pacientes', 'accion': accion, 'alcance': 'todos'} for accion in ('consultar', 'crear', 'editar', 'activar')]}

@contextmanager
def contexto():
    conexiones = ConexionesSimuladas(sesion=USUARIO)
    with patch('src.app.generar_hash', return_value='HASH_PRUEBA'), patch('src.app.comparar_hash', return_value=True):
        aplicacion = crear_aplicacion(conexiones, SECRETO, limitar_intentos=False)
    with TestClient(aplicacion, raise_server_exceptions=False) as cliente:
        cliente.headers['Origin'] = ORIGEN
        yield (cliente, conexiones, aplicacion)

def iniciar(cliente):
    assert cliente.post('/api/auth/login', json={'nombreUsuario': 'ANA', 'contrasena': 'Mi clave!2026'}).status_code == 200

class PruebasAPI(unittest.TestCase):

    def test_inicio_y_registro(self):
        with contexto() as contexto_prueba:
            cliente, conexiones, _ = contexto_prueba
            self.assertEqual(cliente.get('/api/auth/status').json(), {'necesitaAdministrador': True})
            respuesta = cliente.post('/api/auth/register', json=REGISTRO)
            self.assertEqual(respuesta.status_code, 201)
            self.assertEqual(respuesta.json(), {'esAdministrador': True})
            self.assertIn('httponly', respuesta.headers['set-cookie'].lower())
            self.assertIn('samesite=strict', respuesta.headers['set-cookie'].lower())
            self.assertIn('max-age=7200', respuesta.headers['set-cookie'].lower())
            self.assertEqual(cliente.get('/api/auth/session').json(), USUARIO)

    def test_cierre_revoca_token(self):
        with contexto() as contexto_prueba:
            cliente, _, _ = contexto_prueba
            iniciar(cliente)
            token = cliente.cookies['medilab_session']
            self.assertEqual(cliente.post('/api/auth/logout', json={}).status_code, 200)
            cliente.cookies.set('medilab_session', token)
            self.assertEqual(cliente.get('/api/auth/session').status_code, 401)

    def test_requiere_sesion_01(self):
        with contexto() as contexto_prueba:
            ruta = '/api/auth/session'
            cliente, _, _ = contexto_prueba
            self.assertEqual(cliente.get(ruta).status_code, 401)

    def test_requiere_sesion_02(self):
        with contexto() as contexto_prueba:
            ruta = '/api/pacientes'
            cliente, _, _ = contexto_prueba
            self.assertEqual(cliente.get(ruta).status_code, 401)

    def test_requiere_sesion_03(self):
        with contexto() as contexto_prueba:
            ruta = '/api/pacientes/25'
            cliente, _, _ = contexto_prueba
            self.assertEqual(cliente.get(ruta).status_code, 401)

    def test_requiere_sesion_04(self):
        with contexto() as contexto_prueba:
            ruta = '/api/personas/por-documento'
            cliente, _, _ = contexto_prueba
            self.assertEqual(cliente.get(ruta).status_code, 401)

    def test_token_alterado_y_otra_instancia(self):
        with contexto() as contexto_prueba:
            cliente, conexiones, _ = contexto_prueba
            iniciar(cliente)
            token = cliente.cookies['medilab_session']
            cliente.cookies.clear()
            cliente.cookies.set('medilab_session', token + 'x')
            self.assertEqual(cliente.get('/api/auth/session').status_code, 401)
            with patch('src.app.generar_hash', return_value='HASH_PRUEBA'):
                otra = crear_aplicacion(conexiones, SECRETO, limitar_intentos=False)
            with TestClient(otra) as otro_cliente:
                otro_cliente.cookies.set('medilab_session', token)
                self.assertEqual(otro_cliente.get('/api/auth/session').status_code, 401)

    def test_cuenta_desactivada(self):
        with contexto() as contexto_prueba:
            cliente, conexiones, _ = contexto_prueba
            iniciar(cliente)
            conexiones.opciones['sesion'] = None
            self.assertEqual(cliente.get('/api/auth/session').status_code, 401)

    def test_credenciales_incorrectas(self):
        with contexto() as contexto_prueba:
            cliente, _, aplicacion = contexto_prueba
            aplicacion.state.servicios.comparar_hash = lambda *_: False
            respuesta = cliente.post('/api/auth/login', json={'nombreUsuario': 'ana', 'contrasena': 'incorrecta'})
            self.assertEqual(respuesta.status_code, 401)
            self.assertEqual(respuesta.json()['message'], 'Usuario o contraseña incorrectos.')

    def test_pacientes_contrato_completo(self):
        with contexto() as contexto_prueba:
            cliente, conexiones, _ = contexto_prueba
            iniciar(cliente)
            self.assertEqual(cliente.get('/api/pacientes?q=Ana&page=2&estado=activos').status_code, 200)
            self.assertEqual(conexiones.consultas[-1]['parametros'], [7, 'Ana', 2, 'activos'])
            self.assertEqual(cliente.get('/api/pacientes/25').json()['idPaciente'], 25)
            self.assertEqual(cliente.post('/api/pacientes', json=PERSONA).json(), {'idPaciente': 25})
            self.assertEqual(cliente.put('/api/pacientes/25', json=PERSONA).status_code, 200)
            self.assertEqual(cliente.patch('/api/pacientes/25/estado', json={'activo': False}).json(), {'message': 'Estado actualizado.'})
            conexiones.opciones['paciente'] = None
            self.assertEqual(cliente.get('/api/pacientes/25').status_code, 404)

    def test_persona_documento_y_permisos_vigentes(self):
        with contexto() as contexto_prueba:
            cliente, conexiones, _ = contexto_prueba
            iniciar(cliente)
            ruta = '/api/personas/por-documento?tipoDocumento=cedula&numeroDocumento=1710034065'
            self.assertEqual(cliente.get(ruta).json(), {'persona': None})
            conexiones.opciones['sesion'] = {**USUARIO, 'permisos': [{'modulo': 'pacientes', 'accion': 'consultar', 'alcance': 'propios'}]}
            self.assertEqual(cliente.get('/api/pacientes').status_code, 200)
            self.assertEqual(cliente.get(ruta).status_code, 403)
            self.assertEqual(cliente.post('/api/pacientes', json=PERSONA).status_code, 403)
            self.assertEqual(cliente.patch('/api/pacientes/25/estado', json={'activo': False}).status_code, 403)

    def test_errores_formulario_01(self):
        with contexto() as contexto_prueba:
            cambio = {'numeroDocumento': '1710034066'}
            campo = 'numeroDocumento'
            cliente, conexiones, _ = contexto_prueba
            respuesta = cliente.post('/api/auth/register', json={**REGISTRO, **cambio})
            self.assertEqual(respuesta.status_code, 400)
            self.assertIn(campo, [e['field'] for e in respuesta.json()['errors']])
            self.assertEqual(conexiones.consultas, [])

    def test_errores_formulario_02(self):
        with contexto() as contexto_prueba:
            cambio = {'fechaNacimiento': '2023-02-29'}
            campo = 'fechaNacimiento'
            cliente, conexiones, _ = contexto_prueba
            respuesta = cliente.post('/api/auth/register', json={**REGISTRO, **cambio})
            self.assertEqual(respuesta.status_code, 400)
            self.assertIn(campo, [e['field'] for e in respuesta.json()['errors']])
            self.assertEqual(conexiones.consultas, [])

    def test_errores_formulario_03(self):
        with contexto() as contexto_prueba:
            cambio = {'correo': 'incorrecto'}
            campo = 'correo'
            cliente, conexiones, _ = contexto_prueba
            respuesta = cliente.post('/api/auth/register', json={**REGISTRO, **cambio})
            self.assertEqual(respuesta.status_code, 400)
            self.assertIn(campo, [e['field'] for e in respuesta.json()['errors']])
            self.assertEqual(conexiones.consultas, [])

    def test_errores_formulario_04(self):
        with contexto() as contexto_prueba:
            cambio = {'confirmarContrasena': 'diferente'}
            campo = 'confirmarContrasena'
            cliente, conexiones, _ = contexto_prueba
            respuesta = cliente.post('/api/auth/register', json={**REGISTRO, **cambio})
            self.assertEqual(respuesta.status_code, 400)
            self.assertIn(campo, [e['field'] for e in respuesta.json()['errors']])
            self.assertEqual(conexiones.consultas, [])

    def test_errores_formulario_05(self):
        with contexto() as contexto_prueba:
            cambio = {'rol': 'administrador'}
            campo = ''
            cliente, conexiones, _ = contexto_prueba
            respuesta = cliente.post('/api/auth/register', json={**REGISTRO, **cambio})
            self.assertEqual(respuesta.status_code, 400)
            self.assertIn(campo, [e['field'] for e in respuesta.json()['errors']])
            self.assertEqual(conexiones.consultas, [])

    def test_traduccion_errores_postgresql_01(self):
        with contexto() as contexto_prueba:
            codigo = '23505'
            estado = 409
            cliente, conexiones, _ = contexto_prueba
            conexiones.opciones['errorConsulta'] = codigo
            respuesta = cliente.get('/api/auth/status')
            self.assertEqual(respuesta.status_code, estado)
            self.assertEqual(respuesta.headers['cache-control'], 'no-store')
            self.assertNotIn('HASH', respuesta.text)

    def test_traduccion_errores_postgresql_02(self):
        with contexto() as contexto_prueba:
            codigo = 'P0002'
            estado = 404
            cliente, conexiones, _ = contexto_prueba
            conexiones.opciones['errorConsulta'] = codigo
            respuesta = cliente.get('/api/auth/status')
            self.assertEqual(respuesta.status_code, estado)
            self.assertEqual(respuesta.headers['cache-control'], 'no-store')
            self.assertNotIn('HASH', respuesta.text)

    def test_traduccion_errores_postgresql_03(self):
        with contexto() as contexto_prueba:
            codigo = '42501'
            estado = 403
            cliente, conexiones, _ = contexto_prueba
            conexiones.opciones['errorConsulta'] = codigo
            respuesta = cliente.get('/api/auth/status')
            self.assertEqual(respuesta.status_code, estado)
            self.assertEqual(respuesta.headers['cache-control'], 'no-store')
            self.assertNotIn('HASH', respuesta.text)

    def test_traduccion_errores_postgresql_04(self):
        with contexto() as contexto_prueba:
            codigo = '22023'
            estado = 400
            cliente, conexiones, _ = contexto_prueba
            conexiones.opciones['errorConsulta'] = codigo
            respuesta = cliente.get('/api/auth/status')
            self.assertEqual(respuesta.status_code, estado)
            self.assertEqual(respuesta.headers['cache-control'], 'no-store')
            self.assertNotIn('HASH', respuesta.text)

    def test_traduccion_errores_postgresql_05(self):
        with contexto() as contexto_prueba:
            codigo = '22007'
            estado = 400
            cliente, conexiones, _ = contexto_prueba
            conexiones.opciones['errorConsulta'] = codigo
            respuesta = cliente.get('/api/auth/status')
            self.assertEqual(respuesta.status_code, estado)
            self.assertEqual(respuesta.headers['cache-control'], 'no-store')
            self.assertNotIn('HASH', respuesta.text)

    def test_traduccion_errores_postgresql_06(self):
        with contexto() as contexto_prueba:
            codigo = '22008'
            estado = 400
            cliente, conexiones, _ = contexto_prueba
            conexiones.opciones['errorConsulta'] = codigo
            respuesta = cliente.get('/api/auth/status')
            self.assertEqual(respuesta.status_code, estado)
            self.assertEqual(respuesta.headers['cache-control'], 'no-store')
            self.assertNotIn('HASH', respuesta.text)

    def test_traduccion_errores_postgresql_07(self):
        with contexto() as contexto_prueba:
            codigo = 'ECONNREFUSED'
            estado = 503
            cliente, conexiones, _ = contexto_prueba
            conexiones.opciones['errorConsulta'] = codigo
            respuesta = cliente.get('/api/auth/status')
            self.assertEqual(respuesta.status_code, estado)
            self.assertEqual(respuesta.headers['cache-control'], 'no-store')
            self.assertNotIn('HASH', respuesta.text)

    def test_traduccion_errores_postgresql_08(self):
        with contexto() as contexto_prueba:
            codigo = '08006'
            estado = 503
            cliente, conexiones, _ = contexto_prueba
            conexiones.opciones['errorConsulta'] = codigo
            respuesta = cliente.get('/api/auth/status')
            self.assertEqual(respuesta.status_code, estado)
            self.assertEqual(respuesta.headers['cache-control'], 'no-store')
            self.assertNotIn('HASH', respuesta.text)

    def test_traduccion_errores_postgresql_09(self):
        with contexto() as contexto_prueba:
            codigo = 'XX000'
            estado = 500
            cliente, conexiones, _ = contexto_prueba
            conexiones.opciones['errorConsulta'] = codigo
            respuesta = cliente.get('/api/auth/status')
            self.assertEqual(respuesta.status_code, estado)
            self.assertEqual(respuesta.headers['cache-control'], 'no-store')
            self.assertNotIn('HASH', respuesta.text)

    def test_origen_json_y_limite_tamano(self):
        with contexto() as contexto_prueba:
            cliente, _, _ = contexto_prueba
            self.assertEqual(cliente.post('/api/auth/login', json={}, headers={'Origin': 'https://otro.example'}).status_code, 403)
            self.assertEqual(cliente.post('/api/auth/login', content='{}').status_code, 403)
            self.assertEqual(cliente.post('/api/auth/login', content='{', headers={'Content-Type': 'application/json'}).status_code, 400)
            self.assertEqual(cliente.post('/api/auth/login', content='x' * 24577, headers={'Content-Type': 'application/json'}).status_code, 413)

    def test_publicos_y_api_desconocida(self):
        with contexto() as contexto_prueba:
            cliente, _, _ = contexto_prueba
            self.assertEqual(cliente.get('/').status_code, 200)
            self.assertEqual(cliente.get('/assets/app.js').status_code, 200)
            self.assertEqual(cliente.get('/api/no-existe').status_code, 404)
            self.assertEqual(cliente.get('/.env').status_code, 404)
            self.assertEqual(cliente.get('/').headers['x-content-type-options'], 'nosniff')

    def test_bcrypt_compatible_con_hash_bcryptjs(self):
        archivo = __import__('pathlib').Path(__file__).parents[1] / 'hash_compatibilidad.json'
        datos = json.loads(archivo.read_text(encoding='utf-8'))
        self.assertTrue(comparar_hash(datos['contrasena'], datos['hash']))
        self.assertTrue(not comparar_hash('otra contraseña', datos['hash']))

    def test_limites_no_bloquean_correccion_formulario(self):
        conexiones = ConexionesSimuladas()
        with patch('src.app.generar_hash', return_value='HASH_PRUEBA'), patch('src.app.comparar_hash', return_value=False):
            aplicacion = crear_aplicacion(conexiones, SECRETO)
        with TestClient(aplicacion) as cliente:
            cliente.headers['Origin'] = ORIGEN
            for _ in range(25):
                self.assertEqual(cliente.post('/api/auth/register', json={}).status_code, 400)
            acceso = {'nombreUsuario': 'ana', 'contrasena': 'incorrecta'}
            for _ in range(20):
                self.assertEqual(cliente.post('/api/auth/login', json=acceso).status_code, 401)
            self.assertEqual(cliente.post('/api/auth/login', json=acceso).status_code, 429)
            self.assertEqual(cliente.post('/api/auth/register', json=REGISTRO).status_code, 201)
if __name__ == '__main__':
    unittest.main(verbosity=2)
