"""Pruebas opcionales: solo se ejecutan con SGLC_INTEGRACION=1 y medilab_test*."""
import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from fastapi.testclient import TestClient
from src.app import crear_aplicacion
from src.datos.db import GrupoConexiones
from tests.componentes.test_api import PERSONA, REGISTRO, SECRETO, ORIGEN


@unittest.skipUnless(os.getenv('SGLC_INTEGRACION') == '1', 'Requiere PostgreSQL de pruebas y SGLC_INTEGRACION=1')
class PruebasPostgreSQL(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.conexiones = GrupoConexiones()
        nombre = cls.conexiones.consultar('SELECT current_database() AS db')[0]['db']
        if not nombre.startswith('medilab_test'):
            cls.conexiones.cerrar()
            raise RuntimeError('Solo se permite reiniciar una base medilab_test*.')
        raiz = Path(__file__).resolve().parents[2]
        cls.conexiones.consultar((raiz / 'sql/02_procedimientos.sql').read_text(encoding='utf-8'))
        cls.conexiones.consultar((raiz / 'sql/03_gestion.sql').read_text(encoding='utf-8'))
        cls.conexiones.consultar((raiz / 'sql/04_perfiles.sql').read_text(encoding='utf-8'))
        cls.conexiones.consultar((raiz / 'sql/06_imagenes.sql').read_text(encoding='utf-8'))
        cls.conexiones.consultar((raiz / 'sql/07_referencias.sql').read_text(encoding='utf-8'))
        cls.conexiones.consultar((raiz / 'sql/08_listados.sql').read_text(encoding='utf-8'))
        cls.conexiones.consultar('TRUNCATE public."Persona",public."Usuario",public."Auditoria" RESTART IDENTITY CASCADE')
        cls.aplicacion = crear_aplicacion(cls.conexiones, SECRETO, limitar_intentos=False)
        cls.cliente = TestClient(cls.aplicacion, raise_server_exceptions=False)
        cls.cliente.headers['Origin'] = ORIGEN

    @classmethod
    def tearDownClass(cls):
        cls.cliente.close()
        cls.conexiones.cerrar()

    def test_01_primer_registro_concurrente(self):
        self.assertTrue(self.cliente.get('/api/auth/status').json()['necesitaAdministrador'])
        def registrar(numero):
            with TestClient(self.aplicacion) as cliente:
                datos = {**REGISTRO, 'tipoDocumento': 'otro', 'numeroDocumento': f'TEST{numero}',
                         'nombreUsuario': f'usuario{numero}'}
                respuesta = cliente.post('/api/auth/register', json=datos, headers={'Origin': ORIGEN})
                return respuesta, cliente.cookies.get('medilab_session')
        with ThreadPoolExecutor(max_workers=2) as ejecutor:
            respuestas = list(ejecutor.map(registrar, (1, 2)))
        for respuesta, _ in respuestas:
            self.assertEqual(respuesta.status_code, 201, respuesta.text)
        self.assertEqual(sum(r.json()['esAdministrador'] for r, _ in respuestas), 1)
        type(self).token_admin = next(t for r, t in respuestas if r.json()['esAdministrador'])
        type(self).token_paciente = next(t for r, t in respuestas if not r.json()['esAdministrador'])
        self.assertFalse(self.cliente.get('/api/auth/status').json()['necesitaAdministrador'])

    def autenticar(self, administrador=True):
        self.cliente.cookies.clear()
        self.cliente.cookies.set('medilab_session', self.token_admin if administrador else self.token_paciente)

    def test_02_login_y_hashes(self):
        respuesta = self.cliente.post('/api/auth/login', json={'nombreUsuario': 'USUARIO1', 'contrasena': REGISTRO['contrasena']})
        self.assertEqual(respuesta.status_code, 200)
        self.assertIn('HttpOnly', respuesta.headers['set-cookie'])
        respuesta = self.cliente.post('/api/auth/login', json={'nombreUsuario': 'usuario1', 'contrasena': 'incorrecta'})
        self.assertEqual(respuesta.status_code, 401)
        hash_guardado = self.conexiones.consultar('SELECT "contrasenaHash" FROM public."Usuario" LIMIT 1')[0]['contrasenaHash']
        self.assertRegex(hash_guardado, r'^\$2[aby]\$12\$')

    def test_03_paciente_crud_y_auditoria(self):
        self.autenticar()
        respuesta = self.cliente.post('/api/pacientes', json=PERSONA)
        self.assertEqual(respuesta.status_code, 201, respuesta.text)
        identificador = respuesta.json()['idPaciente']
        type(self).id_paciente_creado = identificador
        respuesta = self.cliente.get('/api/pacientes?q=1710034065')
        self.assertEqual(respuesta.json()['total'], 1)
        self.assertEqual(self.cliente.put(f'/api/pacientes/{identificador}', json={**PERSONA, 'telefono': '0999999999'}).status_code, 200)
        self.assertEqual(self.cliente.get(f'/api/pacientes/{identificador}').json()['telefono'], '0999999999')
        self.assertEqual(self.cliente.patch(f'/api/pacientes/{identificador}/estado', json={'activo': False}).status_code, 200)
        self.assertFalse(self.cliente.get(f'/api/pacientes/{identificador}').json()['activo'])
        auditoria = self.conexiones.consultar("SELECT count(*) AS n FROM public.\"Auditoria\" WHERE entidad='Paciente'")[0]['n']
        self.assertEqual(auditoria, 3)

    def test_04_alcance_propio_y_sql(self):
        self.autenticar(False)
        lista = self.cliente.get('/api/pacientes').json()
        self.assertEqual(lista['total'], 1)
        self.assertEqual(self.cliente.post('/api/pacientes', json=PERSONA).status_code, 403)
        self.assertEqual(self.cliente.get(f'/api/pacientes/{self.id_paciente_creado}').status_code, 404)
        self.assertEqual(self.cliente.put(f'/api/pacientes/{self.id_paciente_creado}', json=PERSONA).status_code, 403)
        propio = lista['items'][0]['idPaciente']
        anterior = self.cliente.get(f'/api/pacientes/{propio}').json()
        datos = {k: anterior.get(k) or '' for k in PERSONA}
        datos['direccion'] = 'Nueva dirección'
        self.assertEqual(self.cliente.put(f'/api/pacientes/{propio}', json=datos).status_code, 200)

    def test_05_validacion_duplicados_origen(self):
        self.autenticar()
        self.assertEqual(self.cliente.post('/api/pacientes', json=PERSONA).status_code, 409)
        self.assertEqual(self.cliente.post('/api/pacientes', json={**PERSONA, 'numeroDocumento': '1710034066'}).status_code, 400)
        self.assertEqual(self.cliente.post('/api/pacientes', json=PERSONA, headers={'Origin': 'https://otro.example'}).status_code, 403)
        self.assertEqual(self.cliente.get('/api/pacientes', params={'q': "'; DROP TABLE Persona;--"}).status_code, 200)

    def test_06_autocompletar_persona_sin_duplicar(self):
        self.autenticar()
        self.conexiones.consultar('INSERT INTO public."Persona" ("tipoDocumento","numeroDocumento",nombres,apellidos,"fechaNacimiento",sexo,"creadoEn",activo) VALUES (%s,%s,%s,%s,%s,%s,localtimestamp,true)',
            ['otro', 'SOLOPERSONA', 'Lucía', 'Vera', '2001-04-10', 'femenino'])
        ruta = '/api/personas/por-documento?tipoDocumento=otro&numeroDocumento=SOLOPERSONA'
        anterior = self.cliente.get(ruta).json()['persona']
        self.assertIsNone(anterior['idPaciente'])
        respuesta = self.cliente.post('/api/pacientes', json={**PERSONA, 'tipoDocumento': 'otro', 'numeroDocumento': 'SOLOPERSONA',
            'nombres': 'Lucía', 'apellidos': 'Vera', 'fechaNacimiento': '2001-04-10', 'sexo': 'femenino'})
        self.assertEqual(respuesta.status_code, 201, respuesta.text)
        actual = self.cliente.get(ruta).json()['persona']
        self.assertEqual(anterior['idPersona'], actual['idPersona'])
        self.assertEqual(actual['idPaciente'], respuesta.json()['idPaciente'])

    def test_07_permisos_en_vivo_y_revocacion(self):
        self.autenticar(False)
        self.conexiones.consultar('UPDATE public."Rol" SET activo=false WHERE codigo=%s', ['paciente'])
        self.assertEqual(self.cliente.get('/api/pacientes').status_code, 403)
        self.conexiones.consultar('UPDATE public."Rol" SET activo=true WHERE codigo=%s', ['paciente'])
        self.assertEqual(self.cliente.post('/api/auth/logout', json={}).status_code, 200)
        self.autenticar(False)
        self.assertEqual(self.cliente.get('/api/auth/session').status_code, 401)
