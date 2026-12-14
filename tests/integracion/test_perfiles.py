import unittest
from tests.integracion import test_gestion as gestion_bd
PERSONA,CLAVE=gestion_bd.PERSONA,gestion_bd.CLAVE


class PruebasPerfilesPostgreSQL(gestion_bd.PruebasGestionPostgreSQL):
    # Reutiliza la preparación de una base temporal y su limpieza automática.
    def test_gestion_permisos_y_recuperacion(self):
        cliente=self.cliente
        registro={**PERSONA,'nombreUsuario':'administrador','contrasena':CLAVE,'confirmarContrasena':CLAVE}
        self.assertEqual(cliente.post('/api/auth/register',json=registro).status_code,201)
        self.assertEqual(cliente.get('/api/auth/session').json()['perfilActivo'],'personal')
        self.assertEqual(cliente.get('/api/dashboard').status_code,200)
        ajeno=cliente.post('/api/pacientes',json={**PERSONA,'numeroDocumento':'AJENO01','correo':'otro@example.test'}).json()['idPaciente']
        self.conexiones.consultar('INSERT INTO public."UsuarioRol"("idUsuario","idRol","asignadoEn") SELECT 1,"idRol",localtimestamp FROM public."Rol" WHERE codigo=\'paciente\'')
        propio=self.conexiones.consultar('INSERT INTO public."Paciente"("idPersona","registradoEn",activo) VALUES(1,localtimestamp,true) RETURNING "idPaciente"')[0]['idPaciente']
        self.assertTrue(cliente.get('/api/auth/session').json()['requiereSeleccion'])
        self.assertEqual(cliente.get('/api/pacientes').status_code,409)
        self.assertEqual(cliente.post('/api/auth/perfil',json={'perfil':'no-asignado'}).status_code,400)
        self.assertEqual(cliente.post('/api/auth/perfil',json={'perfil':'paciente'}).status_code,200)
        sesion=cliente.get('/api/auth/session').json();self.assertEqual(sesion['roles'],['Paciente'])
        pacientes=cliente.get('/api/pacientes').json()
        self.assertEqual(pacientes['total'],1);self.assertEqual(pacientes['items'][0]['idPaciente'],propio)
        self.assertEqual(cliente.get(f'/api/pacientes/{ajeno}').status_code,404)
        self.assertEqual(cliente.put(f'/api/pacientes/{ajeno}',json=PERSONA).status_code,403)
        self.assertEqual(cliente.get('/api/usuarios').status_code,403)
        self.assertEqual(cliente.get('/api/medicos').status_code,403)
        self.assertEqual(cliente.post('/api/pacientes',json=PERSONA).status_code,403)
        self.assertEqual(cliente.put(f'/api/pacientes/{propio}',json=PERSONA).status_code,200)
        dashboard=cliente.get('/api/dashboard').json()
        self.assertEqual([c['codigo'] for c in dashboard['cifras']],['solicitudes','seguimiento','resultados'])
        token_paciente=cliente.cookies.get('medilab_session')
        self.assertEqual(cliente.post('/api/auth/perfil',json={'perfil':'personal'}).status_code,200)
        self.assertEqual(cliente.get('/api/pacientes').json()['total'],2)
        resumen=cliente.get('/api/dashboard').json()['cifras']
        self.assertEqual(next(c['total'] for c in resumen if c['codigo']=='pacientes'),2)
        token_personal=cliente.cookies.get('medilab_session')
        cliente.cookies.clear();cliente.cookies.set('medilab_session',token_paciente)
        self.assertEqual(cliente.get('/api/auth/session').status_code,401)
        cliente.cookies.clear();cliente.cookies.set('medilab_session',token_personal)
        self.conexiones.consultar('DELETE FROM public."UsuarioRol" WHERE "idUsuario"=1 AND "idRol" IN (SELECT "idRol" FROM public."Rol" WHERE codigo=\'administrador\')')
        self.assertEqual(cliente.get('/api/auth/session').json()['perfilActivo'],'paciente')
        self.assertEqual(cliente.get('/api/usuarios').status_code,403)
        self.assertEqual(cliente.get('/api/pacientes').json()['total'],1)
        self.conexiones.consultar("INSERT INTO public.\"Rol\"(codigo,nombre,activo) VALUES('recepcion_propia','Recepción propia',true)")
        self.conexiones.consultar("INSERT INTO public.\"UsuarioRol\"(\"idUsuario\",\"idRol\",\"asignadoEn\") SELECT 1,\"idRol\",localtimestamp FROM public.\"Rol\" WHERE codigo='recepcion_propia'")
        self.conexiones.consultar("INSERT INTO public.\"RolPermiso\"(\"idRol\",\"idPermiso\",\"asignadoEn\") SELECT r.\"idRol\",p.\"idPermiso\",localtimestamp FROM public.\"Rol\" r CROSS JOIN public.\"Permiso\" p JOIN public.\"Modulo\" m USING(\"idModulo\") JOIN public.\"Accion\" a USING(\"idAccion\") WHERE r.codigo='recepcion_propia' AND m.codigo='pacientes' AND a.codigo='consultar' AND p.alcance='propios'")
        self.conexiones.consultar("INSERT INTO public.\"RolPermiso\"(\"idRol\",\"idPermiso\",\"asignadoEn\") SELECT r.\"idRol\",p.\"idPermiso\",localtimestamp FROM public.\"Rol\" r CROSS JOIN public.\"Permiso\" p JOIN public.\"Modulo\" m USING(\"idModulo\") JOIN public.\"Accion\" a USING(\"idAccion\") WHERE r.codigo='paciente' AND m.codigo='pacientes' AND a.codigo='consultar' AND p.alcance='todos' ON CONFLICT DO NOTHING")
        self.assertEqual(cliente.get('/api/auth/session').json()['perfilActivo'],'personal')
        self.assertEqual(cliente.get('/api/pacientes').json()['total'],1)
        self.assertEqual(cliente.get(f'/api/pacientes/{ajeno}').status_code,404)



if __name__=='__main__':unittest.main()
