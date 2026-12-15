"""Consultas de acceso y pacientes; conserva los procedimientos existentes."""
import json


class RepositorioBase:
    def __init__(self, conexiones):
        self.conexiones = conexiones

    def configurado(self):
        return self.conexiones.consultar('SELECT public.fn_sistema_configurado() AS configured')[0]['configured']

    def registrar(self, persona, hash_nuevo):
        return self.conexiones.consultar('CALL public.sp_registrar_usuario(%s::jsonb, %s::text, NULL::integer, NULL::boolean)', [json.dumps(persona, ensure_ascii=False), hash_nuevo])[0]

    def usuario_login(self, nombre):
        return self.conexiones.consultar('SELECT public.fn_usuario_login(%s) AS usuario', [nombre])[0]['usuario']

    def registrar_acceso(self, usuario):
        self.conexiones.consultar('CALL public.sp_registrar_acceso(%s)', [usuario])

    def sesion(self, identificador):
        return self.conexiones.consultar('SELECT public.fn_usuario_sesion(%s) AS usuario', [identificador])[0]['usuario']

    def listar(self, usuario, datos):
        return self.conexiones.consultar('SELECT public.fn_buscar_pacientes(%s,%s,%s,%s) AS resultado', [usuario, datos['q'], datos['page'], datos['estado']])[0]['resultado']

    def obtener(self, usuario, identificador):
        return self.conexiones.consultar('SELECT public.fn_obtener_paciente(%s,%s) AS paciente', [usuario, identificador])[0]['paciente']

    def guardar(self, usuario, identificador, datos):
        if identificador is None:
            consulta = 'CALL public.sp_guardar_paciente(%s,NULL::integer,%s::jsonb,NULL::integer)'
            parametros = [usuario, json.dumps(datos, ensure_ascii=False)]
        else:
            consulta = 'CALL public.sp_guardar_paciente(%s,%s,%s::jsonb,NULL::integer)'
            parametros = [usuario, identificador, json.dumps(datos, ensure_ascii=False)]
        return self.conexiones.consultar(consulta, parametros)[0]['p_resultado']

    def estado(self, usuario, identificador, activo):
        self.conexiones.consultar('CALL public.sp_cambiar_estado_paciente(%s,%s,%s)', [usuario, identificador, activo])

    def persona_documento(self, usuario, datos):
        return self.conexiones.consultar('SELECT public.fn_persona_por_documento(%s,%s,%s) AS persona', [usuario, datos['tipoDocumento'], datos['numeroDocumento']])[0]['persona']

    def listar_propios(self, usuario, datos):
        return self.conexiones.consultar('SELECT public.fn_buscar_pacientes_propios(%s,%s,%s,%s) AS resultado',[usuario,datos['q'],datos['page'],datos['estado']])[0]['resultado']

    def obtener_propio(self, usuario, identificador):
        return self.conexiones.consultar('SELECT public.fn_obtener_paciente_propio(%s,%s) AS paciente',[usuario,identificador])[0]['paciente']

    def guardar_propio(self, usuario, identificador, datos):
        return self.conexiones.consultar('CALL public.sp_guardar_paciente_propio(%s,%s,%s::jsonb,NULL::integer)',[usuario,identificador,json.dumps(datos,ensure_ascii=False)])[0]['p_resultado']
