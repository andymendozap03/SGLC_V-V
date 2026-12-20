"""Referencias reales en PostgreSQL temporal; datos exclusivamente ficticios."""
import copy
import os
import unittest
from pathlib import Path
from tests.integracion import test_gestion as soporte

BASE={'sexoAplicable':'femenino','edadDesde':18,'edadHasta':65,'unidadEdad':'anios','limiteInferior':'-1.2500','limiteSuperior':'20.5000','fuente':'Protocolo ficticio de prueba','unidad':'U'}

@unittest.skipUnless(os.getenv('SGLC_INTEGRACION')=='1','Requiere PostgreSQL temporal')
class PruebasReferenciasPostgreSQL(unittest.TestCase):
 setUp=soporte.PruebasGestionPostgreSQL.setUp
 cerrar=soporte.PruebasGestionPostgreSQL.cerrar
 def pedir(self,metodo,ruta,datos=None,codigo=200):
  r=getattr(self.cliente,metodo)('/api'+ruta,json=datos) if datos is not None else getattr(self.cliente,metodo)('/api'+ruta)
  self.assertEqual(r.status_code,codigo,r.text)
  return r.json()
 def preparar(self,reglas=None):
  self.pedir('post','/auth/register',{**soporte.PERSONA,'nombreUsuario':'administrador','contrasena':soporte.CLAVE,'confirmarContrasena':soporte.CLAVE},201)
  self.admin=self.pedir('get','/auth/session')['idUsuario']
  categoria=self.pedir('post','/examenes/catalogos',{'nombre':'Pruebas'},201)['id']
  self.examen={'idCategoriaExamen':categoria,'codigo':'REF-DEMO','nombre':'Prueba de referencias','precioActual':'3.5000','parametros':[{'nombre':'Parámetro ficticio','tipoValor':'numerico','unidad':'U','referenciaTexto':'Nota anterior','referencias':copy.deepcopy([BASE] if reglas is None else reglas)}]}
  self.id=self.pedir('post','/examenes',self.examen,201)['id']
  return self.leer()
 def leer(self):
  self.actual=next(e for e in self.pedir('get','/examenes')['items'] if e['idExamen']==self.id)
  self.parametro=self.actual['parametros'][0]
  return self.parametro
 def guardar(self):
  self.pedir('put',f'/examenes/{self.id}',self.examen)
  return self.leer()
 def evaluar(self,**datos):
  return self.pedir('post',f"/examenes/parametros/{self.parametro['idParametroExamen']}/referencia/evaluar",{'fechaNacimiento':'2000-01-01','fechaMuestra':'2025-01-01','sexo':'femenino','unidad':'U',**datos})
 def test_sexo_edad_fin_exclusivo_y_precision(self):
  self.preparar()
  self.assertEqual(self.evaluar()['referencia']['limiteInferior'],'-1.2500')
  self.assertEqual(self.evaluar(sexo='masculino')['estado'],'sin_coincidencia')
  self.assertEqual(self.evaluar(fechaMuestra='2017-12-31')['estado'],'sin_coincidencia')
  self.assertEqual(self.evaluar(fechaMuestra='2018-01-01')['estado'],'seleccionada')
  self.assertEqual(self.evaluar(fechaMuestra='2065-01-01')['estado'],'sin_coincidencia')
 def test_meses_calendario_y_dias(self):
  self.preparar([{**BASE,'edadDesde':1,'edadHasta':2,'unidadEdad':'meses'}])
  self.assertEqual(self.evaluar(fechaNacimiento='2024-01-31',fechaMuestra='2024-02-28')['estado'],'sin_coincidencia')
  self.assertEqual(self.evaluar(fechaNacimiento='2024-01-31',fechaMuestra='2024-02-29')['estado'],'seleccionada')
  self.examen['parametros'][0]['idParametroExamen']=self.parametro['idParametroExamen']
  self.examen['parametros'][0]['referencias']=[{**BASE,'edadDesde':0,'edadHasta':15,'unidadEdad':'dias'}];self.guardar()
  self.assertEqual(self.evaluar(fechaNacimiento='2024-01-01',fechaMuestra='2024-01-15')['estado'],'seleccionada')
  self.assertEqual(self.evaluar(fechaNacimiento='2024-01-01',fechaMuestra='2024-01-16')['estado'],'sin_coincidencia')
 def test_solapamiento_no_elige_primera_fila(self):
  self.preparar([BASE,{**BASE,'edadDesde':40,'edadHasta':80}])
  r=self.evaluar(fechaNacimiento='1975-01-01');self.assertEqual(r['estado'],'ambigua');self.assertIsNone(r['referencia'])
 def test_condiciones_incompletas_no_caen_en_generica(self):
  self.preparar([BASE,{**BASE,'condiciones':{'embarazo':True,'edadGestacionalDesde':'12','edadGestacionalHasta':'20'}}])
  self.assertEqual(self.evaluar()['estado'],'datos_incompletos')
  self.assertEqual(self.evaluar(contexto={'embarazo':False})['estado'],'seleccionada')
  self.assertEqual(self.evaluar(contexto={'embarazo':True,'edadGestacionalSemanas':15})['estado'],'ambigua')
 def test_metodo_unidad_y_vigencia(self):
  self.preparar([{**BASE,'metodo':'Método de prueba','tipoMuestra':'suero','vigenteDesde':'2020-01-01','vigenteHasta':'2026-01-01'}])
  self.assertEqual(self.evaluar()['estado'],'datos_incompletos')
  self.assertEqual(self.evaluar(metodo='Otro',tipoMuestra='suero')['estado'],'sin_coincidencia')
  self.assertEqual(self.evaluar(metodo='Método de prueba',tipoMuestra='suero')['estado'],'seleccionada')
  self.assertEqual(self.evaluar(metodo='Método de prueba',tipoMuestra='suero',fechaMuestra='2026-01-01')['estado'],'sin_coincidencia')
 def test_edicion_versiona_y_no_duplica_al_guardar_sin_cambios(self):
  self.preparar();anterior=self.parametro['referencias'][0]
  self.examen['parametros'][0]={k:v for k,v in self.parametro.items() if k not in ('idExamen','posicion')};self.guardar()
  self.assertEqual(self.parametro['referencias'][0]['idReferenciaParametro'],anterior['idReferenciaParametro'])
  self.examen['parametros'][0]['referencias'][0]['limiteSuperior']='25';self.guardar()
  self.assertNotEqual(self.parametro['referencias'][0]['idReferenciaParametro'],anterior['idReferenciaParametro'])
  filas=self.conexiones.consultar('SELECT activo FROM public."ReferenciaParametro" WHERE "idReferenciaParametro"=%s',[anterior['idReferenciaParametro']])
  self.assertFalse(filas[0]['activo'])
 def test_edicion_legacy_no_elimina_reglas(self):
  self.preparar();self.examen['parametros'][0]['idParametroExamen']=self.parametro['idParametroExamen'];del self.examen['parametros'][0]['referencias'];self.guardar()
  self.assertEqual(len(self.parametro['referencias']),1)
 def test_permiso_del_paciente_no_permite_evaluar(self):
  self.preparar();self.pedir('post','/auth/logout',{})
  self.pedir('post','/auth/register',{**soporte.PERSONA,'numeroDocumento':'OTRO','nombreUsuario':'paciente','contrasena':soporte.CLAVE,'confirmarContrasena':soporte.CLAVE},201)
  self.pedir('post',f"/examenes/parametros/{self.parametro['idParametroExamen']}/referencia/evaluar",{},403)
 def test_snapshot_permanece_tras_cambiar_catalogo(self):
  self.preparar()
  # Preparación del resultado aislado; el módulo clínico completo no forma parte de esta prueba.
  c=self.conexiones
  c.consultar('CALL public.sp_guardar_paciente(%s,NULL::integer,%s::jsonb,NULL::integer)',[self.admin,__import__('json').dumps(soporte.PERSONA)])
  paciente=c.consultar('SELECT "idPaciente" FROM public."Paciente"')[0]['idPaciente']
  laboratorio=c.consultar('INSERT INTO public."Laboratorio"(nombre,ruc,direccion,"zonaHoraria") VALUES(\'Pruebas\',\'1234567890001\',\'Quevedo\',\'America/Guayaquil\') RETURNING "idLaboratorio"')[0]['idLaboratorio']
  agenda=c.consultar('INSERT INTO public."AgendaCupo"("idLaboratorio",inicio,fin,capacidad,habilitado) VALUES(%s,\'2025-01-01\',\'2025-01-02\',1,true) RETURNING "idAgendaCupo"',[laboratorio])[0]['idAgendaCupo']
  solicitud=c.consultar('INSERT INTO public."SolicitudExamen"("idPaciente","idAgendaCupo","idUsuarioRegistro",codigo,"solicitadoEn",estado) VALUES(%s,%s,%s,\'SIM-1\',\'2025-01-01\',\'pendiente\') RETURNING "idSolicitudExamen"',[paciente,agenda,self.admin])[0]['idSolicitudExamen']
  detalle=c.consultar('INSERT INTO public."DetalleSolicitud"("idSolicitudExamen","idExamen","nombreExamen","precioPactado") VALUES(%s,%s,\'Prueba\',3.5) RETURNING "idDetalleSolicitud"',[solicitud,self.id])[0]['idDetalleSolicitud']
  resultado=c.consultar('INSERT INTO public."ResultadoExamen"("idDetalleSolicitud","idParametroExamen","nombreParametro","tipoValor",unidad,obligatorio) VALUES(%s,%s,\'Prueba\',\'numerico\',\'U\',true) RETURNING "idResultadoExamen"',[detalle,self.parametro['idParametroExamen']])[0]['idResultadoExamen']
  foto=c.consultar('CALL public.sp_aplicar_referencia_resultado(%s,%s,\'2025-01-01\'::date,\'{}\'::jsonb,NULL::jsonb)',[self.admin,resultado])[0]['p_referencia']
  self.examen['parametros'][0]={k:v for k,v in self.parametro.items() if k not in ('idExamen','posicion')};self.examen['parametros'][0]['referencias'][0]['limiteSuperior']='30';self.guardar()
  self.assertEqual(c.consultar('SELECT "referenciaAplicada" FROM public."ResultadoExamen" WHERE "idResultadoExamen"=%s',[resultado])[0]['referenciaAplicada'],foto)
  archivo=Path(__file__).resolve().parents[2]/'sql/07_referencias.sql';c.consultar(archivo.read_text(encoding='utf-8'))
  self.assertEqual(c.consultar('SELECT "referenciaAplicada" FROM public."ResultadoExamen" WHERE "idResultadoExamen"=%s',[resultado])[0]['referenciaAplicada'],foto)

 def test_orden_de_condiciones_no_cambia_configuracion(self):
  self.preparar([{**BASE,'condiciones':{'embarazo':True}},BASE])
  self.assertEqual(self.evaluar(contexto={'embarazo':False})['estado'],'seleccionada')

 def test_lote_preserva_personal_y_no_se_duplica(self):
  import json
  from scripts.cargar_datos import generar
  self.preparar([])
  c=self.conexiones
  antes=c.consultar('SELECT "nombreUsuario","contrasenaHash",activo FROM public."Usuario" WHERE "idUsuario"=%s',[self.admin])[0]
  raiz=Path(__file__).resolve().parents[2]
  c.consultar((raiz/'sql/09_carga_pacientes.sql').read_text(encoding='utf-8'))
  lote=list(generar(20))
  from src.negocio.seguridad import generar_hash
  huella=generar_hash('Clave ficticia de carga!2026')
  primero=c.consultar('CALL public.sp_cargar_pacientes(%s,%s::jsonb,%s,NULL::jsonb)',[self.admin,json.dumps(lote),huella])[0]['p_resultado']
  segundo=c.consultar('CALL public.sp_cargar_pacientes(%s,%s::jsonb,%s,NULL::jsonb)',[self.admin,json.dumps(lote),huella])[0]['p_resultado']
  self.assertEqual(primero,{'personas':20,'pacientes':20,'usuarios':20})
  self.assertEqual(segundo,{'personas':0,'pacientes':0,'usuarios':0})
  self.assertEqual(c.consultar('SELECT "nombreUsuario","contrasenaHash",activo FROM public."Usuario" WHERE "idUsuario"=%s',[self.admin])[0],antes)
  self.assertEqual(self.pedir('get','/usuarios')['total'],1)
  self.assertEqual(self.pedir('get','/usuarios?tipo=pacientes')['total'],20)
  self.assertEqual(len(self.pedir('get','/usuarios?tipo=pacientes')['items']),10)
  self.assertEqual(len(self.pedir('get','/usuarios?tipo=pacientes&page=2')['items']),10)
