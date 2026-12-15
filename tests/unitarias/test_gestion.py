"""Reglas, límites y adaptadores de gestión; sin base de datos ni correo real."""
import base64
from io import BytesIO
import unittest
from unittest.mock import Mock, patch
from PIL import Image
from src.negocio.validacion import ErrorValidacion
from src.negocio.validacion_gestion import decimal_cuatro, validar_gestion, validar_laboratorio
from src.negocio.servicios_gestion import ServiciosGestion
from src.datos.imagenes import AlmacenImagenes
from src.datos.correo import CorreoSMTP
from src.app import Limites, ErrorHTTP

CLAVE='Contraseña ficticia!2026'
PERSONA={'tipoDocumento':'otro','numeroDocumento':'PRUEBA01','nombres':'Ana','apellidos':'Prueba','fechaNacimiento':'2000-01-01','sexo':'femenino','direccion':'Quevedo','telefono':'0991234567','correo':'ana@example.test'}


class PruebasGestion(unittest.TestCase):
    def setUp(self):
        self.repositorio=Mock()
        self.correo=Mock()
        self.hash=Mock(return_value='HASH_FICTICIO')
        self.servicio=ServiciosGestion(self.repositorio,self.correo,'secreto-ficticio-exclusivo-de-pruebas',self.hash,Mock(return_value=True))

    def test_decimal_preserva_cuatro_posiciones(self):
        self.assertEqual(decimal_cuatro({'valor':'10.5'},'valor',100),'10.5000')

    def test_decimal_rechaza_precision_excesiva(self):
        with self.assertRaises(ErrorValidacion):decimal_cuatro({'valor':'1.00001'},'valor',100)

    def test_decimal_rechaza_negativos(self):
        with self.assertRaises(ErrorValidacion):decimal_cuatro({'valor':'-0.0001'},'valor',100)

    def test_decimal_rechaza_nan(self):
        with self.assertRaises(ErrorValidacion):decimal_cuatro({'valor':'NaN'},'valor',100)

    def test_comision_no_excede_cien(self):
        with self.assertRaises(ErrorValidacion):validar_gestion('medicos',{**PERSONA,'comision':'100.0001','especialidades':[]})

    def test_especialidades_sin_principal_rechazadas(self):
        with self.assertRaises(ErrorValidacion):validar_gestion('medicos',{**PERSONA,'comision':'10','especialidades':[{'idEspecialidad':1,'principal':False}]})

    def test_especialidades_duplicadas_rechazadas(self):
        with self.assertRaises(ErrorValidacion):validar_gestion('medicos',{**PERSONA,'comision':'10','especialidades':[{'idEspecialidad':1,'principal':True},{'idEspecialidad':1,'principal':False}]})

    def test_usuario_admite_varios_roles(self):
        datos=validar_gestion('usuarios',{**PERSONA,'nombreUsuario':'Ana','roles':[1,2],'contrasena':CLAVE,'confirmarContrasena':CLAVE})
        self.assertEqual(datos['roles'],[1,2]);self.assertEqual(datos['nombreUsuario'],'ana')

    def test_usuario_necesita_rol(self):
        with self.assertRaises(ErrorValidacion):validar_gestion('usuarios',{**PERSONA,'nombreUsuario':'ana','roles':[]},False)

    def test_rol_no_admite_permisos_duplicados(self):
        with self.assertRaises(ErrorValidacion):validar_gestion('roles',{'codigo':'recepcion','nombre':'Recepción','permisos':[1,1]})

    def test_creacion_de_usuario_guarda_solo_hash(self):
        self.servicio.guardar(1,'usuarios',None,{**PERSONA,'nombreUsuario':'Ana','roles':[2],'contrasena':CLAVE,'confirmarContrasena':CLAVE})
        argumentos=self.repositorio.guardar.call_args.args
        self.assertNotIn('contrasena',argumentos[3]);self.assertNotIn('confirmarContrasena',argumentos[3]);self.assertEqual(argumentos[4],'HASH_FICTICIO')

    def test_huella_no_es_codigo_y_depende_del_usuario(self):
        huella=self.servicio.huella_codigo(1,'123456')
        self.assertEqual(len(huella),64);self.assertNotEqual(huella,self.servicio.huella_codigo(2,'123456'))

    def test_codigo_seis_digitos_con_ceros_iniciales(self):
        self.repositorio.cuenta_correo.return_value={'idUsuario':3,'correo':'ana@example.test'}
        with patch('src.negocio.servicios_gestion.secrets.randbelow',return_value=12):self.servicio.solicitar_codigo('ana@example.test')
        self.correo.enviar_codigo.assert_called_once_with('ana@example.test','000012')
        self.assertEqual(self.repositorio.crear_recuperacion.call_args.args,(3,self.servicio.huella_codigo(3,'000012')))

    def test_cuenta_ausente_no_envia_correo(self):
        self.repositorio.cuenta_correo.return_value=None
        self.servicio.solicitar_codigo('ausente@example.test')
        self.correo.enviar_codigo.assert_not_called()

    def test_codigo_incorrecto_muestra_error_controlado(self):
        self.repositorio.cuenta_correo.return_value={'idUsuario':3,'correo':'ana@example.test'}
        self.repositorio.recuperar.return_value=False
        with self.assertRaises(ErrorValidacion):self.servicio.recuperar({'correo':'ana@example.test','codigo':'123456','contrasena':CLAVE,'confirmarContrasena':CLAVE})

    def test_codigo_no_admite_letras(self):
        with self.assertRaises(ErrorValidacion):self.servicio.recuperar({'correo':'ana@example.test','codigo':'12AB56','contrasena':CLAVE,'confirmarContrasena':CLAVE})
        self.repositorio.recuperar.assert_not_called()

    def test_recuperacion_devuelve_solo_identificador(self):
        self.repositorio.cuenta_correo.return_value={'idUsuario':3,'correo':'ana@example.test'}
        self.repositorio.recuperar.return_value=True
        self.assertEqual(self.servicio.recuperar({'correo':'ana@example.test','codigo':'123456','contrasena':CLAVE,'confirmarContrasena':CLAVE}),3)

    def test_perfil_no_cambia_documento(self):
        self.repositorio.perfil.return_value=PERSONA
        self.servicio.guardar_perfil(1,{**PERSONA,'numeroDocumento':'OTRO','tipoDocumento':'pasaporte'})
        self.assertEqual(self.repositorio.guardar_perfil.call_args.args[1]['numeroDocumento'],'PRUEBA01')

    def test_clave_actual_incorrecta_no_actualiza(self):
        self.servicio.comparar_hash.return_value=False
        with self.assertRaises(ErrorValidacion):self.servicio.cambiar_contrasena(1,{'actual':'incorrecta','contrasena':CLAVE,'confirmarContrasena':CLAVE})
        self.repositorio.cambiar_clave.assert_not_called()

    def test_laboratorio_rechaza_zona_inexistente(self):
        with self.assertRaises(ErrorValidacion):validar_laboratorio({'nombre':'Laboratorio','ruc':'1234567890001','direccion':'Quevedo','zonaHoraria':'No/Existe'})

    def test_laboratorio_rechaza_ruc_incompleto(self):
        with self.assertRaises(ErrorValidacion):validar_laboratorio({'nombre':'Laboratorio','ruc':'123','direccion':'Quevedo','zonaHoraria':'America/Guayaquil'})

    def test_imagen_se_normaliza_y_limita_dimensiones(self):
        salida=BytesIO();Image.new('RGB',(1500,800),'teal').save(salida,format='PNG')
        conexiones=Mock()
        almacen=AlmacenImagenes(conexiones)
        almacen.guardar('perfil',7,'data:image/png;base64,'+base64.b64encode(salida.getvalue()).decode(),7)
        consulta, parametros=conexiones.consultar.call_args.args
        self.assertIn('CALL public.sp_guardar_imagen',consulta)
        self.assertEqual(parametros[:3],[7,'perfil',7])
        with Image.open(BytesIO(parametros[3])) as foto:self.assertLessEqual(max(foto.size),512)

    def test_imagen_no_admite_svg(self):
        conexiones=Mock()
        with self.assertRaises(ErrorValidacion):
            AlmacenImagenes(conexiones).guardar('perfil',7,'data:image/svg+xml;base64,PHN2Zz4=',7)
        conexiones.consultar.assert_not_called()

    def test_imagen_no_admite_destino_externo(self):
        with self.assertRaises(ValueError):AlmacenImagenes(Mock()).obtener('../externo',1)

    def test_imagen_recupera_binario_sin_codificarlo_como_texto(self):
        conexiones=Mock();conexiones.consultar.return_value=[{'imagen':memoryview(b'PNG')}]
        self.assertEqual(AlmacenImagenes(conexiones).obtener('perfil',7,7),b'PNG')
        conexiones.consultar.assert_called_once_with('SELECT public.fn_imagen(%s,%s,%s) AS imagen',['perfil',7,7])

    def test_limite_de_cinco_intentos(self):
        limites=Limites()
        for _ in range(5):limites.consumir('recuperar','cuenta',900,5,'Espera')
        with self.assertRaises(ErrorHTTP) as error:limites.consumir('recuperar','cuenta',900,5,'Espera')
        self.assertEqual(error.exception.estado,429)

    def test_smtp_sin_configuracion_no_envia(self):
        with patch.dict('os.environ',{},clear=True):
            self.assertFalse(CorreoSMTP().configurado)
            with self.assertRaises(RuntimeError):CorreoSMTP().enviar_codigo('ana@example.test','123456')


if __name__=='__main__':unittest.main()
