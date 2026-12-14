"""Acceso parametrizado a las funciones transaccionales de PostgreSQL."""
import json


class RepositorioGestion:
    def __init__(self, conexiones):
        self.conexiones = conexiones

    def funcion(self, nombre, parametros):
        # Los nombres provienen exclusivamente de las llamadas internas de esta clase.
        consulta = 'SELECT public.' + nombre + '(' + ','.join(['%s'] * len(parametros)) + ') AS resultado'
        return self.conexiones.consultar(consulta, parametros)[0]['resultado']

    def listar(self, usuario, modulo, filtros):
        return self.funcion('fn_gestion_listar', [usuario, modulo, filtros['q'], filtros['page'], filtros['estado'], filtros.get('tipo', 'todos')])

    def catalogos(self, usuario, modulo):
        return self.funcion('fn_gestion_catalogos', [usuario, modulo])

    def guardar(self, usuario, modulo, identificador, datos, hash_nuevo=None):
        return self.funcion('fn_gestion_guardar', [usuario, modulo, identificador, json.dumps(datos, ensure_ascii=False), hash_nuevo])

    def estado(self, usuario, modulo, identificador, activo):
        return self.funcion('fn_gestion_estado', [usuario, modulo, identificador, activo])

    def persona(self, usuario, modulo, datos):
        return self.funcion('fn_gestion_persona', [usuario, modulo, datos['tipoDocumento'], datos['numeroDocumento']])

    def agregar_catalogo(self, usuario, modulo, nombre):
        return self.funcion('fn_catalogo_agregar', [usuario, modulo, nombre])

    def perfil(self, usuario):
        return self.funcion('fn_perfil', [usuario])

    def guardar_perfil(self, usuario, datos):
        return self.funcion('fn_perfil_guardar', [usuario, json.dumps(datos, ensure_ascii=False)])

    def laboratorio(self):
        return self.conexiones.consultar('SELECT to_jsonb(l) AS resultado FROM public."Laboratorio" l ORDER BY "idLaboratorio" LIMIT 1')[0:1]

    def guardar_laboratorio(self, usuario, datos):
        return self.funcion('fn_laboratorio_guardar', [usuario, json.dumps(datos, ensure_ascii=False)])

    def cuenta_correo(self, correo):
        filas = self.conexiones.consultar('SELECT u."idUsuario",p.correo FROM public."Usuario" u JOIN public."Persona" p USING("idPersona") WHERE lower(p.correo)=lower(%s) AND u.activo AND p.activo LIMIT 2', [correo])
        return filas[0] if len(filas) == 1 else None

    def crear_recuperacion(self, usuario, huella):
        return self.funcion('fn_recuperacion_crear', [usuario, huella])

    def recuperar(self, usuario, token, hash_nuevo):
        return self.funcion('fn_recuperacion_cambiar', [usuario, token, hash_nuevo])

    def credencial(self, usuario):
        return self.conexiones.consultar('SELECT "contrasenaHash" FROM public."Usuario" WHERE "idUsuario"=%s AND activo', [usuario])[0]['contrasenaHash']

    def cambiar_clave(self, usuario, hash_anterior, hash_nuevo):
        return self.funcion('fn_cuenta_cambiar_clave', [usuario, hash_anterior, hash_nuevo])

    def dashboard(self, usuario, perfil, modulos):
        return self.funcion('fn_dashboard',[usuario,perfil,json.dumps(modulos)])
