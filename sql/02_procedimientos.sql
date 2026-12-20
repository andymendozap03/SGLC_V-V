-- Ejecutar en bdLaboratorio DESPUES del esquema de 28 tablas.
-- Instalacion repetible. No borra pacientes ni usuarios; no reinicia permisos ya configurados.
BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS "uq_Usuario_nombre_normalizado" ON public."Usuario" (lower("nombreUsuario"));

CREATE OR REPLACE PROCEDURE public.sp_inicializar_seguridad() LANGUAGE plpgsql AS $$
DECLARE v_mod integer; v_admin integer; v_paciente integer;
BEGIN
INSERT INTO public."Rol" (codigo,nombre,descripcion,activo) VALUES
 ('administrador','Administrador','Administracion del laboratorio',true),
 ('paciente','Paciente','Consulta y edicion de sus propios datos',true),
 ('laboratorista','Laboratorista','Personal de laboratorio',true),
 ('contador','Contador','Personal contable',true)
ON CONFLICT (codigo) DO NOTHING;
INSERT INTO public."Modulo" (codigo,nombre,activo) VALUES ('pacientes','Pacientes',true) ON CONFLICT (codigo) DO NOTHING;
INSERT INTO public."Accion" (codigo,nombre) VALUES ('consultar','Consultar'),('crear','Crear'),('editar','Editar'),('activar','Activar o desactivar') ON CONFLICT (codigo) DO NOTHING;

 SELECT "idModulo" INTO v_mod FROM public."Modulo" WHERE codigo='pacientes';
 IF NOT EXISTS(SELECT 1 FROM public."Permiso" WHERE "idModulo"=v_mod) THEN
   SELECT "idRol" INTO v_admin FROM public."Rol" WHERE codigo='administrador';
   SELECT "idRol" INTO v_paciente FROM public."Rol" WHERE codigo='paciente';
   INSERT INTO public."Permiso" ("idModulo","idAccion",alcance,activo)
   SELECT v_mod,"idAccion",'todos',true FROM public."Accion" WHERE codigo IN ('consultar','crear','editar','activar');
   INSERT INTO public."Permiso" ("idModulo","idAccion",alcance,activo)
   SELECT v_mod,"idAccion",'propios',true FROM public."Accion" WHERE codigo IN ('consultar','editar');
   INSERT INTO public."RolPermiso" ("idRol","idPermiso","asignadoEn")
   SELECT v_admin,"idPermiso",localtimestamp FROM public."Permiso" WHERE "idModulo"=v_mod AND alcance='todos';
   INSERT INTO public."RolPermiso" ("idRol","idPermiso","asignadoEn")
   SELECT v_paciente,"idPermiso",localtimestamp FROM public."Permiso" WHERE "idModulo"=v_mod AND alcance='propios';
 END IF;

END $$;
CALL public.sp_inicializar_seguridad();

CREATE OR REPLACE FUNCTION public.fn_sistema_configurado() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM public."Usuario");
$$;

CREATE OR REPLACE FUNCTION public.fn_tiene_permiso(p_usuario integer,p_accion text,p_persona integer DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT EXISTS (
 SELECT 1 FROM public."Usuario" u
 JOIN public."Persona" pe ON pe."idPersona"=u."idPersona" AND pe.activo
 JOIN public."UsuarioRol" ur ON ur."idUsuario"=u."idUsuario"
 JOIN public."Rol" r ON r."idRol"=ur."idRol" AND r.activo
 JOIN public."RolPermiso" rp ON rp."idRol"=r."idRol"
 JOIN public."Permiso" p ON p."idPermiso"=rp."idPermiso" AND p.activo
 JOIN public."Modulo" m ON m."idModulo"=p."idModulo" AND m.activo AND m.codigo='pacientes'
 JOIN public."Accion" a ON a."idAccion"=p."idAccion" AND a.codigo=p_accion
 WHERE u."idUsuario"=p_usuario AND u.activo AND (p.alcance='todos' OR (p.alcance='propios' AND u."idPersona"=p_persona))
 );
$$;

CREATE OR REPLACE FUNCTION public.fn_persona_por_documento(p_usuario integer,p_tipo text,p_documento text) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=public,pg_temp AS $$
DECLARE v_persona jsonb;
BEGIN
 IF NOT public.fn_tiene_permiso(p_usuario,'crear',NULL) OR NOT public.fn_tiene_permiso(p_usuario,'consultar',NULL) THEN
 RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('idPersona',pe."idPersona",'tipoDocumento',pe."tipoDocumento",'numeroDocumento',pe."numeroDocumento",
 'nombres',pe.nombres,'apellidos',pe.apellidos,'fechaNacimiento',pe."fechaNacimiento",'sexo',pe.sexo,
 'direccion',pe.direccion,'telefono',pe.telefono,'correo',pe.correo,'idPaciente',pa."idPaciente") INTO v_persona
 FROM public."Persona" pe LEFT JOIN public."Paciente" pa USING ("idPersona")
 WHERE pe."tipoDocumento"=p_tipo AND pe."numeroDocumento"=p_documento;
 RETURN v_persona;
END $$;

CREATE OR REPLACE FUNCTION public.fn_usuario_login(p_nombre text) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT jsonb_build_object('idUsuario',u."idUsuario",'contrasenaHash',u."contrasenaHash")
 FROM public."Usuario" u JOIN public."Persona" p USING ("idPersona")
 WHERE lower(u."nombreUsuario")=lower(p_nombre) AND u.activo AND p.activo;
$$;

CREATE OR REPLACE FUNCTION public.fn_usuario_sesion(p_usuario integer) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT jsonb_build_object('idUsuario',u."idUsuario",'idPersona',u."idPersona",'nombreUsuario',u."nombreUsuario",'nombres',pe.nombres,'apellidos',pe.apellidos,
 'roles',coalesce((SELECT jsonb_agg(r.nombre ORDER BY r.nombre) FROM public."UsuarioRol" ur JOIN public."Rol" r USING ("idRol") WHERE ur."idUsuario"=u."idUsuario" AND r.activo),'[]'::jsonb),
 'permisos',coalesce((SELECT jsonb_agg(s.obj) FROM (SELECT DISTINCT jsonb_build_object('modulo',m.codigo,'accion',a.codigo,'alcance',p.alcance) obj
 FROM public."UsuarioRol" ur JOIN public."Rol" r USING ("idRol") JOIN public."RolPermiso" rp USING ("idRol") JOIN public."Permiso" p USING ("idPermiso")
 JOIN public."Modulo" m USING ("idModulo") JOIN public."Accion" a USING ("idAccion")
 WHERE ur."idUsuario"=u."idUsuario" AND r.activo AND p.activo AND m.activo) s),'[]'::jsonb))
 FROM public."Usuario" u JOIN public."Persona" pe USING ("idPersona") WHERE u."idUsuario"=p_usuario AND u.activo AND pe.activo;
$$;

CREATE OR REPLACE FUNCTION public.fn_cedula_ecuador_valida(p_cedula text) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=public,pg_temp AS $$
DECLARE v_provincia integer; v_suma integer=0; v_digito integer; i integer;
BEGIN
 IF p_cedula IS NULL OR p_cedula !~ '^[0-9]{10}$' THEN RETURN false; END IF;
 v_provincia=substring(p_cedula,1,2)::integer;
 IF NOT (v_provincia BETWEEN 1 AND 24 OR v_provincia=30) OR substring(p_cedula,3,1)::integer>5
 OR (v_provincia=30 AND substring(p_cedula,3,1) NOT IN ('4','5')) THEN RETURN false; END IF;
 FOR i IN 1..9 LOOP
   v_digito=substring(p_cedula,i,1)::integer * CASE WHEN i % 2=1 THEN 2 ELSE 1 END;
   IF v_digito>9 THEN v_digito=v_digito-9; END IF;
   v_suma=v_suma+v_digito;
 END LOOP;
 RETURN ((10-v_suma%10)%10)=substring(p_cedula,10,1)::integer;
END $$;

CREATE OR REPLACE PROCEDURE public.sp_validar_persona(p_datos jsonb)
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE v_fecha date;
BEGIN
 IF p_datos IS NULL OR jsonb_typeof(p_datos)<>'object' THEN RAISE EXCEPTION 'Datos invalidos' USING ERRCODE='22023'; END IF;
 IF p_datos->>'tipoDocumento'='cedula' AND NOT public.fn_cedula_ecuador_valida(p_datos->>'numeroDocumento') THEN
 RAISE EXCEPTION 'Cedula ecuatoriana invalida' USING ERRCODE='22023'; END IF;
 IF coalesce(length(btrim(p_datos->>'nombres')),0) NOT BETWEEN 1 AND 150 OR coalesce(length(btrim(p_datos->>'apellidos')),0) NOT BETWEEN 1 AND 150
 OR coalesce(length(btrim(p_datos->>'numeroDocumento')),0) NOT BETWEEN 1 AND 25
 OR coalesce(p_datos->>'tipoDocumento','') NOT IN ('cedula','pasaporte','otro')
 OR coalesce(p_datos->>'sexo','') NOT IN ('femenino','masculino')
 OR coalesce(length(p_datos->>'direccion'),0)>250 OR coalesce(length(p_datos->>'telefono'),0)>25 OR coalesce(length(p_datos->>'correo'),0)>254 THEN
 RAISE EXCEPTION 'Datos invalidos' USING ERRCODE='22023'; END IF;
 v_fecha=(p_datos->>'fechaNacimiento')::date;
 IF v_fecha IS NULL OR v_fecha>current_date OR v_fecha<'1900-01-01'::date THEN RAISE EXCEPTION 'Fecha invalida' USING ERRCODE='22023'; END IF;
END $$;

CREATE OR REPLACE PROCEDURE public.sp_registrar_usuario(p_datos jsonb,p_hash text,INOUT p_id_usuario integer,INOUT p_es_administrador boolean)
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE v_persona integer; v_rol integer; v_paciente integer;
BEGIN
 CALL public.sp_validar_persona(p_datos);
 IF coalesce(p_datos->>'nombreUsuario','') !~ '^[a-z0-9._-]{3,50}$' OR coalesce(p_hash,'') !~ '^\$2[aby]\$12\$' THEN RAISE EXCEPTION 'Cuenta invalida' USING ERRCODE='22023'; END IF;
 -- Serializa el primer registro: dos solicitudes simultaneas nunca crean dos administradores.
 PERFORM pg_advisory_xact_lock(7319202601::bigint);
 SELECT NOT EXISTS(SELECT 1 FROM public."Usuario") INTO p_es_administrador;
 INSERT INTO public."Persona" ("tipoDocumento","numeroDocumento",nombres,apellidos,"fechaNacimiento",sexo,direccion,telefono,correo,"creadoEn",activo)
 VALUES(p_datos->>'tipoDocumento',p_datos->>'numeroDocumento',btrim(p_datos->>'nombres'),btrim(p_datos->>'apellidos'),(p_datos->>'fechaNacimiento')::date,p_datos->>'sexo',nullif(p_datos->>'direccion',''),nullif(p_datos->>'telefono',''),nullif(p_datos->>'correo',''),localtimestamp,true)
 RETURNING "idPersona" INTO v_persona;
 INSERT INTO public."Usuario" ("idPersona","nombreUsuario","contrasenaHash",activo,"creadoEn")
 VALUES(v_persona,lower(p_datos->>'nombreUsuario'),p_hash,true,localtimestamp) RETURNING "idUsuario" INTO p_id_usuario;
 SELECT "idRol" INTO v_rol FROM public."Rol" WHERE codigo=CASE WHEN p_es_administrador THEN 'administrador' ELSE 'paciente' END;
 IF v_rol IS NULL THEN RAISE EXCEPTION 'Instala los roles iniciales'; END IF;
 INSERT INTO public."UsuarioRol" ("idUsuario","idRol","asignadoEn") VALUES(p_id_usuario,v_rol,localtimestamp);
 IF NOT p_es_administrador THEN
 INSERT INTO public."Paciente" ("idPersona","registradoEn",activo) VALUES(v_persona,localtimestamp,true) RETURNING "idPaciente" INTO v_paciente;
 END IF;
 INSERT INTO public."Auditoria" ("idUsuario",fecha,accion,entidad,"idRegistro","camposModificados") VALUES(p_id_usuario,localtimestamp,'crear','Usuario',p_id_usuario::text,'Registro de cuenta; asignacion de rol inicial');
END $$;

CREATE OR REPLACE PROCEDURE public.sp_registrar_acceso(p_usuario integer)
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 UPDATE public."Usuario" SET "ultimoAcceso"=localtimestamp WHERE "idUsuario"=p_usuario AND activo;
END $$;

CREATE OR REPLACE FUNCTION public.fn_obtener_paciente(p_usuario integer,p_paciente integer) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT (to_jsonb(pe)-'activo'-'creadoEn') || jsonb_build_object('idPaciente',pa."idPaciente",'activo',pa.activo,'registradoEn',pa."registradoEn")
 FROM public."Paciente" pa JOIN public."Persona" pe USING ("idPersona")
 WHERE pa."idPaciente"=p_paciente AND public.fn_tiene_permiso(p_usuario,'consultar',pe."idPersona");
$$;

CREATE OR REPLACE FUNCTION public.fn_buscar_pacientes(p_usuario integer,p_busqueda text,p_pagina integer,p_estado text) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=public,pg_temp AS $$
DECLARE v_todos boolean;v_persona integer;
BEGIN
 v_todos=public.fn_tiene_permiso(p_usuario,'consultar',NULL);
 SELECT "idPersona" INTO v_persona FROM public."Usuario" WHERE "idUsuario"=p_usuario AND activo;
 IF NOT v_todos AND NOT public.fn_tiene_permiso(p_usuario,'consultar',v_persona) THEN RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501'; END IF;
 RETURN (WITH filtrados AS MATERIALIZED (
 SELECT pa."idPaciente",pe."idPersona",pe."tipoDocumento",pe."numeroDocumento",pe.nombres,pe.apellidos,pe."fechaNacimiento",pe.telefono,pe.correo,pa.activo,pa."registradoEn"
 FROM public."Paciente" pa JOIN public."Persona" pe USING("idPersona")
 WHERE (v_todos OR pe."idPersona"=v_persona) AND (p_estado='todos' OR pa.activo=(p_estado='activos'))
 AND (coalesce(p_busqueda,'')='' OR lower(pe.nombres||' '||pe.apellidos||' '||pe."numeroDocumento") LIKE '%'||lower(p_busqueda)||'%')
 ), pagina AS (SELECT * FROM filtrados ORDER BY apellidos,nombres,"idPaciente" LIMIT 10 OFFSET ((greatest(p_pagina,1)-1)*10))
 SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(to_jsonb(pagina)) FROM pagina),'[]'::jsonb),'total',(SELECT count(*) FROM filtrados),'page',p_pagina,'pageSize',10));
END $$;

CREATE OR REPLACE PROCEDURE public.sp_guardar_paciente(p_usuario integer,p_paciente integer,p_datos jsonb,INOUT p_resultado integer)
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE v_persona integer; v_existente integer; v_accion text;
BEGIN
 CALL public.sp_validar_persona(p_datos);
 IF p_paciente IS NULL THEN
 IF NOT public.fn_tiene_permiso(p_usuario,'crear',NULL) THEN RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501'; END IF;
 -- Reutiliza una Persona existente (por ejemplo medico o usuario); no duplica sus datos.
 PERFORM pg_advisory_xact_lock(hashtextextended((p_datos->>'tipoDocumento')||':'||(p_datos->>'numeroDocumento'),0));
 SELECT "idPersona" INTO v_existente FROM public."Persona" WHERE "tipoDocumento"=p_datos->>'tipoDocumento' AND "numeroDocumento"=p_datos->>'numeroDocumento' FOR UPDATE;
 IF v_existente IS NOT NULL THEN
 IF EXISTS(SELECT 1 FROM public."Paciente" WHERE "idPersona"=v_existente) THEN RAISE EXCEPTION 'Documento duplicado' USING ERRCODE='23505'; END IF;
 v_persona=v_existente;
 -- No sobrescribe silenciosamente la identidad de una Persona ya existente.
 IF NOT EXISTS(SELECT 1 FROM public."Persona" WHERE "idPersona"=v_persona AND nombres=btrim(p_datos->>'nombres') AND apellidos=btrim(p_datos->>'apellidos') AND "fechaNacimiento"=(p_datos->>'fechaNacimiento')::date AND sexo=p_datos->>'sexo') THEN
 RAISE EXCEPTION 'La identidad existente no coincide' USING ERRCODE='23505'; END IF;
 ELSE
 INSERT INTO public."Persona" ("tipoDocumento","numeroDocumento",nombres,apellidos,"fechaNacimiento",sexo,direccion,telefono,correo,"creadoEn",activo)
 VALUES(p_datos->>'tipoDocumento',p_datos->>'numeroDocumento',btrim(p_datos->>'nombres'),btrim(p_datos->>'apellidos'),(p_datos->>'fechaNacimiento')::date,p_datos->>'sexo',nullif(p_datos->>'direccion',''),nullif(p_datos->>'telefono',''),nullif(p_datos->>'correo',''),localtimestamp,true) RETURNING "idPersona" INTO v_persona;
 END IF;
 INSERT INTO public."Paciente" ("idPersona","registradoEn",activo) VALUES(v_persona,localtimestamp,true) RETURNING "idPaciente" INTO p_resultado;
 v_accion='crear';
 ELSE
 SELECT "idPersona" INTO v_persona FROM public."Paciente" WHERE "idPaciente"=p_paciente FOR UPDATE;
 IF v_persona IS NULL THEN RAISE EXCEPTION 'Paciente no encontrado' USING ERRCODE='P0002'; END IF;
 IF NOT public.fn_tiene_permiso(p_usuario,'editar',v_persona) THEN RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501'; END IF;
 UPDATE public."Persona" SET "tipoDocumento"=p_datos->>'tipoDocumento',"numeroDocumento"=p_datos->>'numeroDocumento',nombres=btrim(p_datos->>'nombres'),apellidos=btrim(p_datos->>'apellidos'),"fechaNacimiento"=(p_datos->>'fechaNacimiento')::date,sexo=p_datos->>'sexo',direccion=nullif(p_datos->>'direccion',''),telefono=nullif(p_datos->>'telefono',''),correo=nullif(p_datos->>'correo','') WHERE "idPersona"=v_persona;
 p_resultado=p_paciente; v_accion='editar';
 END IF;
 INSERT INTO public."Auditoria" ("idUsuario",fecha,accion,entidad,"idRegistro","camposModificados")
 VALUES(p_usuario,localtimestamp,v_accion,'Paciente',p_resultado::text,'Datos de identificacion y contacto; no se almacenan contrasenas en auditoria');
END $$;

CREATE OR REPLACE PROCEDURE public.sp_cambiar_estado_paciente(p_usuario integer,p_paciente integer,p_activo boolean)
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT public.fn_tiene_permiso(p_usuario,'activar',NULL) THEN RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501'; END IF;
 IF p_activo IS NULL THEN RAISE EXCEPTION 'Estado invalido' USING ERRCODE='22023'; END IF;
 UPDATE public."Paciente" SET activo=p_activo WHERE "idPaciente"=p_paciente;
 IF NOT FOUND THEN RAISE EXCEPTION 'Paciente no encontrado' USING ERRCODE='P0002'; END IF;
 -- La baja afecta al perfil Paciente; no desactiva su Persona, Medico o Usuario.
 INSERT INTO public."Auditoria" ("idUsuario",fecha,accion,entidad,"idRegistro","camposModificados")
 VALUES(p_usuario,localtimestamp,'estado','Paciente',p_paciente::text,'activo='||p_activo::text);
END $$;
COMMIT;
