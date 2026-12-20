import unittest
from src.negocio.referencias import validar_referencias, validar_evaluacion
from src.errores import ErrorValidacion

BASE={'sexoAplicable':'femenino','edadDesde':18,'edadHasta':65,'unidadEdad':'anios','limiteInferior':'-1.2500','limiteSuperior':'20.5000','fuente':'Protocolo ficticio de pruebas'}

class PruebasReferencias(unittest.TestCase):
 def test_negativos_y_cuatro_decimales(self):
  self.assertEqual(validar_referencias([BASE],'numerico','U')[0]['limiteInferior'],'-1.2500')
 def test_rechaza_rango_invertido(self):
  with self.assertRaises(ErrorValidacion):validar_referencias([{**BASE,'limiteSuperior':'-2'}],'numerico','U')
 def test_rechaza_limites_exclusivos_iguales(self):
  with self.assertRaises(ErrorValidacion):validar_referencias([{**BASE,'limiteSuperior':'-1.25','incluyeInferior':False}],'numerico','U')
 def test_rechaza_edades_iguales(self):
  with self.assertRaises(ErrorValidacion):validar_referencias([{**BASE,'edadHasta':18}],'numerico','U')
 def test_rechaza_nan_y_precision_excesiva(self):
  for valor in ('NaN','Infinity','0.00001',True):
   with self.subTest(valor=valor),self.assertRaises(ErrorValidacion):validar_referencias([{**BASE,'limiteInferior':valor}],'numerico','U')
 def test_texto_no_acepta_limites(self):
  with self.assertRaises(ErrorValidacion):validar_referencias([BASE],'texto','')
 def test_texto_cualitativo(self):
  self.assertEqual(validar_referencias([{'referenciaTexto':'Negativo','fuente':'Ensayo ficticio'}],'texto','')[0]['referenciaTexto'],'Negativo')
 def test_rechaza_criterios_duplicados(self):
  with self.assertRaises(ErrorValidacion):validar_referencias([BASE,{**BASE,'limiteSuperior':'30'}],'numerico','U')
 def test_rechaza_condiciones_desconocidas(self):
  with self.assertRaises(ErrorValidacion):validar_referencias([{**BASE,'condiciones':{'formula':'eval()'}}],'numerico','U')
 def test_condicion_exige_booleano(self):
  with self.assertRaises(ErrorValidacion):validar_referencias([{**BASE,'condiciones':{'embarazo':'false'}}],'numerico','U')
 def test_gestacion_implica_embarazo(self):
  condiciones=validar_referencias([{**BASE,'condiciones':{'edadGestacionalDesde':12,'edadGestacionalHasta':20}}],'numerico','U')[0]['condiciones']
  self.assertIs(condiciones['embarazo'],True)
 def test_rechaza_fecha_invalida(self):
  with self.assertRaises(ErrorValidacion):validar_referencias([{**BASE,'vigenteDesde':'2025-02-29'}],'numerico','U')
 def test_muestra_anterior_a_nacimiento(self):
  with self.assertRaises(ErrorValidacion):validar_evaluacion({'fechaNacimiento':'2020-01-01','fechaMuestra':'2019-01-01','sexo':'femenino'})
 def test_no_cambia_reglas_anteriores_sin_referencias(self):
  from src.negocio.validacion_gestion import validar_gestion
  datos=validar_gestion('examenes',{'codigo':'DEMO','nombre':'Demostración','idCategoriaExamen':1,'precioActual':'1','parametros':[{'nombre':'P','tipoValor':'texto'}]})
  self.assertNotIn('referencias',datos['parametros'][0])
