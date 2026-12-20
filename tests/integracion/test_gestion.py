"""Flujo de gestión real en una base temporal, aislada de los datos del laboratorio."""
import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4
import psycopg
from fastapi.testclient import TestClient
from src.app import crear_aplicacion
from src.datos.db import GrupoConexiones

SECRETO='secreto-ficticio-exclusivo-para-verificar-la-integracion'
PERSONA={'tipoDocumento':'otro','numeroDocumento':'DEMO001','nombres':'Ana','apellidos':'Pruebas','fechaNacimiento':'2000-05-20','sexo':'femenino','direccion':'Quevedo','telefono':'0991234567','correo':'ana@example.test'}
CLAVE='Clave de pruebas!2026'

@unittest.skipUnless(os.getenv('SGLC_INTEGRACION')=='1','Requiere servidor PostgreSQL de pruebas')
class PruebasGestionPostgreSQL(unittest.TestCase):
    def setUp(self):
        if not os.getenv('PGDATABASE','').startswith('medilab_test'):
            self.fail('La base configurada debe comenzar por medilab_test.')
        self.anterior=os.environ['PGDATABASE']
        self.base='medilab_test_gestion_'+uuid4().hex[:16]
        with psycopg.connect(dbname='postgres',autocommit=True) as conexion:
            conexion.execute(psycopg.sql.SQL('CREATE DATABASE {}').format(psycopg.sql.Identifier(self.base)))
        self.addCleanup(self.cerrar)
        os.environ['PGDATABASE']=self.base
        raiz=Path(__file__).resolve().parents[2]
        with psycopg.connect() as conexion:
            for archivo in ('01_esquema_referencia.sql','02_procedimientos.sql','03_gestion.sql','04_perfiles.sql','06_imagenes.sql','07_referencias.sql','08_listados.sql'):
                conexion.execute((raiz/'sql'/archivo).read_text(encoding='utf-8'),prepare=False)
        self.temporal=TemporaryDirectory()
        self.conexiones=GrupoConexiones()
        self.app=crear_aplicacion(self.conexiones,SECRETO,limitar_intentos=False)
        self.cliente=TestClient(self.app,raise_server_exceptions=False)
        self.cliente.headers['Origin']='http://localhost:3000'

    def cerrar(self):
        if hasattr(self,'cliente'):self.cliente.close()
        if hasattr(self,'conexiones'):self.conexiones.cerrar()
        if hasattr(self,'temporal'):self.temporal.cleanup()
        os.environ['PGDATABASE']=self.anterior
        if not self.base.startswith('medilab_test_gestion_'):
            raise RuntimeError('Destino de limpieza no válido.')
        with psycopg.connect(dbname='postgres',autocommit=True) as conexion:
            conexion.execute(psycopg.sql.SQL('DROP DATABASE {} WITH (FORCE)').format(psycopg.sql.Identifier(self.base)))

    def test_gestion_permisos_y_recuperacion(self):
        cliente,conexiones,app=self.cliente,self.conexiones,self.app
        def pedir(metodo,ruta,datos=None,codigo=200):
            r=getattr(cliente,metodo)('/api'+ruta,json=datos) if datos is not None else getattr(cliente,metodo)('/api'+ruta)
            assert r.status_code==codigo,(ruta,r.status_code,r.text)
            return r.json()
        admin=pedir('post','/auth/register',{**PERSONA,'nombreUsuario':'administrador','contrasena':CLAVE,'confirmarContrasena':CLAVE},201)
        token_admin=cliente.cookies.get('medilab_session')
        assert len(pedir('get','/auth/session')['permisos'])>=24
        especialidad=pedir('post','/medicos/catalogos',{'nombre':'Medicina general'},201)['id']
        medico={**PERSONA,'numeroDocumento':'DEMO002','correo':'medico@example.test','comision':'10.2500','especialidades':[{'idEspecialidad':especialidad,'principal':True}]}
        id_medico=pedir('post','/medicos',medico,201)['id']
        assert pedir('get','/medicos')['items'][0]['especialidades'][0]['principal']
        pedir('put',f'/medicos/{id_medico}',{**medico,'comision':'11.0000'})
        pedir('patch',f'/medicos/{id_medico}/estado',{'activo':False})
        categoria=pedir('post','/examenes/catalogos',{'nombre':'Química sanguínea'},201)['id']
        examen={'idCategoriaExamen':categoria,'codigo':'GLU','nombre':'Glucosa','indicaciones':'Indicaciones de prueba','precioActual':'3.5000','parametros':[{'nombre':'Glucosa','tipoValor':'numerico','unidad':'mg/dL','referenciaTexto':'Referencia de prueba','obligatorio':True,'activo':True}]}
        id_examen=pedir('post','/examenes',examen,201)['id']
        parametro=pedir('get','/examenes')['items'][0]['parametros'][0]
        examen['precioActual']='4.2500';examen['parametros'][0]['idParametroExamen']=parametro['idParametroExamen']
        pedir('put',f'/examenes/{id_examen}',examen)
        assert pedir('get','/examenes')['items'][0]['precioActual']==4.25
        catalogos=pedir('get','/roles/catalogos')['permisos']
        permisos=[p['idPermiso'] for p in catalogos if p['codigoModulo']=='medicos' and p['accion']=='Consultar']
        rol=pedir('post','/roles',{'codigo':'recepcion','nombre':'Recepción','descripcion':'Consulta de médicos','permisos':permisos},201)['id']
        cuenta={**PERSONA,'numeroDocumento':'DEMO003','correo':'personal@example.test','nombreUsuario':'recepcion','roles':[rol],'contrasena':CLAVE,'confirmarContrasena':CLAVE}
        usuario=pedir('post','/usuarios',cuenta,201)['id']
        assert pedir('get','/usuarios?tipo=personal')['total']==2
        pedir('put',f'/usuarios/{usuario}',{k:v for k,v in cuenta.items() if k not in ('contrasena','confirmarContrasena')})
        pedir('put','/laboratorio',{'nombre':'Laboratorio de pruebas','ruc':'1234567890001','direccion':'Quevedo','telefono':'0991234567','correo':'lab@example.test','zonaHoraria':'America/Guayaquil'})
        assert pedir('get','/marca')['nombre']=='Laboratorio de pruebas'
        perfil=pedir('get','/perfil');assert perfil['numeroDocumento']=='DEMO001'
        pedir('put','/perfil',{**PERSONA,'nombres':'Anita','numeroDocumento':'OTRO'})
        assert pedir('get','/perfil')['numeroDocumento']=='DEMO001'
        import base64
        from io import BytesIO
        from PIL import Image
        salida=BytesIO();Image.new('RGB',(30,30),'teal').save(salida,format='PNG')
        imagen='data:image/png;base64,'+base64.b64encode(salida.getvalue()).decode()
        pedir('put','/perfil/foto',{'imagen':imagen})
        pedir('put','/laboratorio/logo',{'imagen':imagen})
        foto=cliente.get('/api/perfil/foto');assert foto.status_code==200
        assert foto.headers['content-type']=='image/png'
        assert cliente.get('/api/marca/logo').content==foto.content
        assert pedir('get','/perfil')['foto'].startswith('/api/perfil/foto?v=')
        assert pedir('get','/marca')['logo'].startswith('/api/marca/logo?v=')
        assert 'fotoPerfil' not in pedir('get','/usuarios')['items'][0]
        assert 'logo' not in pedir('get','/laboratorio')
        almacen=conexiones.consultar('SELECT "fotoPerfil" FROM public."Usuario" WHERE "idUsuario"=%s',[pedir('get','/auth/session')['idUsuario']])[0]['fotoPerfil']
        assert bytes(almacen)==foto.content
        with Image.open(BytesIO(foto.content)) as imagen_db:assert imagen_db.size==(30,30)
        from src.datos.imagenes import AlmacenImagenes
        # Una instancia nueva recupera la misma imagen desde PostgreSQL.
        assert AlmacenImagenes(conexiones).obtener('perfil',pedir('get','/auth/session')['idUsuario'],pedir('get','/auth/session')['idUsuario'])==foto.content
        import psycopg.errors
        with self.assertRaises(psycopg.errors.InsufficientPrivilege):
            AlmacenImagenes(conexiones).guardar('perfil',usuario,imagen,pedir('get','/auth/session')['idUsuario'])
        with self.assertRaises(psycopg.errors.InsufficientPrivilege):
            AlmacenImagenes(conexiones).guardar('laboratorio',1,imagen,usuario)
        pedir('post','/auth/logout',{})
        pedir('post','/auth/login',{'nombreUsuario':'recepcion','contrasena':CLAVE})
        pedir('get','/medicos');pedir('get','/usuarios',codigo=403)
        pedir('post','/medicos',medico,403)
        cliente.cookies.clear()
        pedir('post','/auth/login',{'nombreUsuario':'administrador','contrasena':CLAVE})
        pedir('put',f'/roles/{rol}',{'codigo':'recepcion','nombre':'Recepción','descripcion':'Sin permisos','permisos':[]})
        pedir('post','/auth/logout',{})
        pedir('post','/auth/login',{'nombreUsuario':'recepcion','contrasena':CLAVE})
        pedir('get','/medicos',codigo=403)
        pedir('post','/auth/logout',{})
        pedir('post','/auth/login',{'nombreUsuario':'administrador','contrasena':CLAVE})
        class CorreoSimulado:
            configurado=True
            codigo=None
            def enviar_codigo(self,correo,codigo):
                self.codigo=codigo
        correo=CorreoSimulado();app.state.gestion.correo=correo
        pedir('post','/auth/recuperacion/solicitar',{'correo':'ana@example.test'},202)
        assert len(correo.codigo)==6 and correo.codigo.isdigit()
        with psycopg.connect() as c:
            almacenado=c.execute('SELECT "tokenHash" FROM public."RecuperacionContrasena" ORDER BY "idRecuperacionContrasena" DESC LIMIT 1').fetchone()[0]
            assert almacenado != correo.codigo and len(almacenado)==64
        entrada={'correo':'ana@example.test','codigo':correo.codigo,'contrasena':'Clave recuperada!2026','confirmarContrasena':'Clave recuperada!2026'}
        pedir('post','/auth/recuperacion/confirmar',{**entrada,'codigo':'000000' if correo.codigo!='000000' else '111111'},400)
        pedir('post','/auth/recuperacion/confirmar',entrada)
        pedir('get','/auth/session',codigo=401)
        pedir('post','/auth/recuperacion/confirmar',entrada,400)
        pedir('post','/auth/login',{'nombreUsuario':'administrador','contrasena':'Clave recuperada!2026'})
        pedir('put','/perfil/contrasena',{'actual':'Clave recuperada!2026','contrasena':CLAVE,'confirmarContrasena':CLAVE})
        pedir('get','/auth/session',codigo=401)
        pedir('post','/auth/login',{'nombreUsuario':'administrador','contrasena':CLAVE})


if __name__=='__main__':unittest.main()
