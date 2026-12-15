import unittest
from src.negocio.perfiles import aplicar_perfil


class PruebasPerfiles(unittest.TestCase):
    def setUp(self):
        self.usuario={'idUsuario':1,'roles':['Administrador','Paciente'],'rolesDetalle':[{'codigo':'administrador','nombre':'Administrador'},{'codigo':'paciente','nombre':'Paciente'}],'permisos':[{'modulo':'usuarios','accion':'consultar','alcance':'todos'}],'permisosPorPerfil':{'personal':[{'modulo':'usuarios','accion':'consultar','alcance':'todos'}],'paciente':[{'modulo':'pacientes','accion':'consultar','alcance':'propios'}]}}

    def test_dos_perfiles_exigen_seleccion(self):
        contexto=aplicar_perfil(self.usuario)
        self.assertTrue(contexto['requiereSeleccion']);self.assertEqual(contexto['permisos'],[])

    def test_paciente_no_recibe_permisos_administrativos(self):
        contexto=aplicar_perfil(self.usuario,'paciente')
        self.assertEqual(contexto['roles'],['Paciente'])
        self.assertTrue(all(p['modulo']=='pacientes' and p['alcance']=='propios' for p in contexto['permisos']))
        self.assertNotIn('permisosPorPerfil',contexto)

    def test_personal_no_suma_el_rol_paciente(self):
        contexto=aplicar_perfil(self.usuario,'personal')
        self.assertEqual(contexto['roles'],['Administrador']);self.assertEqual(contexto['permisos'],self.usuario['permisosPorPerfil']['personal'])

    def test_un_solo_perfil_se_selecciona_automaticamente(self):
        self.usuario['rolesDetalle']=self.usuario['rolesDetalle'][:1]
        contexto=aplicar_perfil(self.usuario)
        self.assertFalse(contexto['requiereSeleccion']);self.assertEqual(contexto['perfilActivo'],'personal')

    def test_no_permite_seleccionar_perfil_no_asignado(self):
        self.usuario['rolesDetalle']=self.usuario['rolesDetalle'][1:]
        contexto=aplicar_perfil(self.usuario,'personal')
        self.assertEqual(contexto['perfilActivo'],'paciente')

    def test_preserva_compatibilidad_del_contrato_anterior(self):
        usuario={'idUsuario':1,'roles':['Administrador'],'permisos':[]}
        self.assertIs(aplicar_perfil(usuario),usuario)

    def test_no_modifica_el_usuario_original(self):
        aplicar_perfil(self.usuario,'paciente')
        self.assertEqual(len(self.usuario['roles']),2)


if __name__=='__main__':unittest.main()
