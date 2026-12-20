-- Ampliación repetible: no crea tablas ni modifica registros clínicos existentes.
BEGIN;
CREATE OR REPLACE PROCEDURE public.sp_inicializar_gestion() LANGUAGE plpgsql AS $$
DECLARE v_mod integer; v_codigo text; v_nombre text;
BEGIN
 FOR v_codigo,v_nombre IN SELECT * FROM (VALUES ('medicos','Médicos'),('examenes','Exámenes'),('usuarios','Usuarios'),('roles','Roles y permisos'),('laboratorio','Laboratorio')) s LOOP
  INSERT INTO public."Modulo"(codigo,nombre,activo) VALUES(v_codigo,v_nombre,true) ON CONFLICT(codigo) DO NOTHING;
  SELECT "idModulo" INTO v_mod FROM public."Modulo" WHERE codigo=v_codigo;
  IF NOT EXISTS(SELECT 1 FROM public."Permiso" WHERE "idModulo"=v_mod) THEN
   INSERT INTO public."Permiso"("idModulo","idAccion",alcance,activo) SELECT v_mod,"idAccion",'todos',true FROM public."Accion";
   INSERT INTO public."RolPermiso"("idRol","idPermiso","asignadoEn") SELECT r."idRol",p."idPermiso",localtimestamp FROM public."Rol" r CROSS JOIN public."Permiso" p WHERE r.codigo='administrador' AND p."idModulo"=v_mod ON CONFLICT DO NOTHING;
  END IF;
 END LOOP;
END $$;
CALL public.sp_inicializar_gestion();

CREATE OR REPLACE FUNCTION public.fn_autorizado(p_usuario integer,p_modulo text,p_accion text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM public."Usuario" u JOIN public."Persona" pe USING("idPersona") JOIN public."UsuarioRol" ur USING("idUsuario") JOIN public."Rol" r USING("idRol") JOIN public."RolPermiso" rp USING("idRol") JOIN public."Permiso" p USING("idPermiso") JOIN public."Modulo" m USING("idModulo") JOIN public."Accion" a USING("idAccion") WHERE u."idUsuario"=p_usuario AND u.activo AND pe.activo AND r.activo AND p.activo AND m.activo AND m.codigo=p_modulo AND a.codigo=p_accion AND p.alcance='todos');
$$;
CREATE OR REPLACE FUNCTION public.fn_exigir(p_usuario integer,p_modulo text,p_accion text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF NOT public.fn_autorizado(p_usuario,p_modulo,p_accion) THEN RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501'; END IF; END $$;

CREATE OR REPLACE FUNCTION public.fn_gestion_listar(p_usuario integer,p_modulo text,p_busqueda text,p_pagina integer,p_estado text,p_tipo text DEFAULT 'todos') RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_filas jsonb;v_total bigint;v_offset integer;
BEGIN
 PERFORM public.fn_exigir(p_usuario,p_modulo,'consultar');
 IF p_pagina IS NULL OR p_pagina<1 OR p_pagina>100000 OR p_estado NOT IN ('todos','activos','inactivos') OR p_tipo NOT IN ('todos','personal','pacientes') THEN RAISE EXCEPTION 'Filtros inválidos' USING ERRCODE='22023'; END IF;
 v_offset=(p_pagina-1)*10;p_busqueda=coalesce(p_busqueda,'');
 IF p_modulo='usuarios' THEN
 SELECT count(*) INTO v_total FROM public."Usuario" u JOIN public."Persona" pe USING("idPersona") WHERE (p_busqueda='' OR lower(u."nombreUsuario") LIKE '%'||lower(p_busqueda)||'%' OR lower(pe.nombres||' '||pe.apellidos||' '||pe."numeroDocumento") LIKE '%'||lower(p_busqueda)||'%') AND (p_estado='todos' OR u.activo=(p_estado='activos')) AND (p_tipo='todos' OR (p_tipo='personal')=EXISTS(SELECT 1 FROM public."UsuarioRol" ur JOIN public."Rol" r USING("idRol") WHERE ur."idUsuario"=u."idUsuario" AND r.codigo<>'paciente'));
 WITH pagina AS MATERIALIZED (SELECT u.* FROM public."Usuario" u JOIN public."Persona" pe USING("idPersona") WHERE (p_busqueda='' OR lower(u."nombreUsuario") LIKE '%'||lower(p_busqueda)||'%' OR lower(pe.nombres||' '||pe.apellidos||' '||pe."numeroDocumento") LIKE '%'||lower(p_busqueda)||'%') AND (p_estado='todos' OR u.activo=(p_estado='activos')) AND (p_tipo='todos' OR (p_tipo='personal')=EXISTS(SELECT 1 FROM public."UsuarioRol" ur JOIN public."Rol" r USING("idRol") WHERE ur."idUsuario"=u."idUsuario" AND r.codigo<>'paciente')) ORDER BY u."idUsuario" LIMIT 10 OFFSET v_offset)
 SELECT coalesce(jsonb_agg((to_jsonb(u)-'contrasenaHash'-'fotoPerfil')||(to_jsonb(pe)-'activo'-'creadoEn')||jsonb_build_object('roles',coalesce((SELECT jsonb_agg(jsonb_build_object('idRol',r."idRol",'nombre',r.nombre,'codigo',r.codigo)) FROM public."UsuarioRol" ur JOIN public."Rol" r USING("idRol") WHERE ur."idUsuario"=u."idUsuario"),'[]'),'esPersonal',EXISTS(SELECT 1 FROM public."UsuarioRol" ur JOIN public."Rol" r USING("idRol") WHERE ur."idUsuario"=u."idUsuario" AND r.codigo<>'paciente')) ORDER BY u."idUsuario"),'[]') INTO v_filas FROM pagina u JOIN public."Persona" pe USING("idPersona");
 ELSIF p_modulo='medicos' THEN
 SELECT count(*) INTO v_total FROM public."Medico" m JOIN public."Persona" pe USING("idPersona") WHERE (p_busqueda='' OR lower(pe.nombres||' '||pe.apellidos||' '||pe."numeroDocumento") LIKE '%'||lower(p_busqueda)||'%') AND (p_estado='todos' OR m.activo=(p_estado='activos'));
 WITH pagina AS MATERIALIZED (SELECT m.* FROM public."Medico" m JOIN public."Persona" pe USING("idPersona") WHERE (p_busqueda='' OR lower(pe.nombres||' '||pe.apellidos||' '||pe."numeroDocumento") LIKE '%'||lower(p_busqueda)||'%') AND (p_estado='todos' OR m.activo=(p_estado='activos')) ORDER BY m."idMedico" LIMIT 10 OFFSET v_offset)
 SELECT coalesce(jsonb_agg((to_jsonb(pe)-'creadoEn'-'activo')||to_jsonb(m)||jsonb_build_object('especialidades',coalesce((SELECT jsonb_agg(jsonb_build_object('idEspecialidad',e."idEspecialidad",'nombre',e.nombre,'principal',me.principal) ORDER BY me.principal DESC,e.nombre) FROM public."MedicoEspecialidad" me JOIN public."Especialidad" e USING("idEspecialidad") WHERE me."idMedico"=m."idMedico"),'[]')) ORDER BY m."idMedico"),'[]') INTO v_filas FROM pagina m JOIN public."Persona" pe USING("idPersona");
 ELSIF p_modulo='examenes' THEN
 SELECT count(*) INTO v_total FROM public."Examen" e JOIN public."CategoriaExamen" c USING("idCategoriaExamen") WHERE (p_busqueda='' OR (e.nombre||' '||e.codigo||' '||c.nombre) ILIKE '%'||p_busqueda||'%') AND (p_estado='todos' OR e.activo=(p_estado='activos'));
 WITH pagina AS MATERIALIZED (SELECT e.*,c.nombre categoria FROM public."Examen" e JOIN public."CategoriaExamen" c USING("idCategoriaExamen") WHERE (p_busqueda='' OR (e.nombre||' '||e.codigo||' '||c.nombre) ILIKE '%'||p_busqueda||'%') AND (p_estado='todos' OR e.activo=(p_estado='activos')) ORDER BY e."idExamen" LIMIT 10 OFFSET v_offset)
 SELECT coalesce(jsonb_agg(to_jsonb(e)||jsonb_build_object('parametros',coalesce((SELECT jsonb_agg(to_jsonb(pa)||jsonb_build_object('referencias',public.fn_referencias_parametro(pa."idParametroExamen")) ORDER BY pa.posicion,pa."idParametroExamen") FROM public."ParametroExamen" pa WHERE pa."idExamen"=e."idExamen"),'[]')) ORDER BY e."idExamen"),'[]') INTO v_filas FROM pagina e;
 ELSIF p_modulo='roles' THEN
 SELECT count(*) INTO v_total FROM public."Rol" r WHERE (p_busqueda='' OR (r.nombre||' '||r.codigo) ILIKE '%'||p_busqueda||'%') AND (p_estado='todos' OR r.activo=(p_estado='activos'));
 WITH pagina AS MATERIALIZED (SELECT r.* FROM public."Rol" r WHERE (p_busqueda='' OR (r.nombre||' '||r.codigo) ILIKE '%'||p_busqueda||'%') AND (p_estado='todos' OR r.activo=(p_estado='activos')) ORDER BY r."idRol" LIMIT 10 OFFSET v_offset)
 SELECT coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('permisos',coalesce((SELECT jsonb_agg(rp."idPermiso") FROM public."RolPermiso" rp WHERE rp."idRol"=r."idRol"),'[]')) ORDER BY r."idRol"),'[]') INTO v_filas FROM pagina r;
 ELSE RAISE EXCEPTION 'Módulo inválido' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('total',v_total,'items',v_filas,'page',p_pagina,'pageSize',10);
END $$;

CREATE OR REPLACE FUNCTION public.fn_gestion_catalogos(p_usuario integer,p_modulo text) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
 PERFORM public.fn_exigir(p_usuario,p_modulo,'consultar');
 IF p_modulo='medicos' THEN RETURN jsonb_build_object('especialidades',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY nombre) FROM public."Especialidad" e),'[]'));
 ELSIF p_modulo='examenes' THEN RETURN jsonb_build_object('categorias',coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY nombre) FROM public."CategoriaExamen" c),'[]'));
 ELSIF p_modulo='usuarios' THEN RETURN jsonb_build_object('roles',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY nombre) FROM public."Rol" r),'[]'));
 ELSIF p_modulo='roles' THEN RETURN jsonb_build_object('permisos',coalesce((SELECT jsonb_agg(to_jsonb(p)||jsonb_build_object('modulo',m.nombre,'codigoModulo',m.codigo,'accion',a.nombre) ORDER BY m.nombre,a.nombre,p.alcance) FROM public."Permiso" p JOIN public."Modulo" m USING("idModulo") JOIN public."Accion" a USING("idAccion") WHERE p.activo AND m.activo),'[]'));
 END IF;
 RETURN '{}'::jsonb;
END $$;

CREATE OR REPLACE FUNCTION public.fn_gestion_persona(p_usuario integer,p_modulo text,p_tipo text,p_numero text) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
 PERFORM public.fn_exigir(p_usuario,p_modulo,'crear');
 RETURN (SELECT (to_jsonb(p)-'activo'-'creadoEn')||jsonb_build_object('idMedico',(SELECT "idMedico" FROM public."Medico" WHERE "idPersona"=p."idPersona"),'idUsuario',(SELECT "idUsuario" FROM public."Usuario" WHERE "idPersona"=p."idPersona")) FROM public."Persona" p WHERE "tipoDocumento"=p_tipo AND "numeroDocumento"=p_numero);
END $$;

CREATE OR REPLACE PROCEDURE public.sp_guardar_persona(p_datos jsonb,p_persona integer,INOUT p_resultado integer) LANGUAGE plpgsql AS $$
DECLARE v_id integer;
BEGIN
 CALL public.sp_validar_persona(p_datos);
 IF p_persona IS NULL THEN
  SELECT "idPersona" INTO v_id FROM public."Persona" WHERE "tipoDocumento"=p_datos->>'tipoDocumento' AND "numeroDocumento"=p_datos->>'numeroDocumento' FOR UPDATE;
  IF v_id IS NOT NULL THEN p_resultado=v_id; RETURN; END IF;
  INSERT INTO public."Persona"("tipoDocumento","numeroDocumento",nombres,apellidos,"fechaNacimiento",sexo,direccion,telefono,correo,"creadoEn",activo) VALUES(p_datos->>'tipoDocumento',p_datos->>'numeroDocumento',p_datos->>'nombres',p_datos->>'apellidos',(p_datos->>'fechaNacimiento')::date,p_datos->>'sexo',p_datos->>'direccion',p_datos->>'telefono',p_datos->>'correo',localtimestamp,true) RETURNING "idPersona" INTO v_id;
 ELSE
  UPDATE public."Persona" SET "tipoDocumento"=p_datos->>'tipoDocumento',"numeroDocumento"=p_datos->>'numeroDocumento',nombres=p_datos->>'nombres',apellidos=p_datos->>'apellidos',"fechaNacimiento"=(p_datos->>'fechaNacimiento')::date,sexo=p_datos->>'sexo',direccion=p_datos->>'direccion',telefono=p_datos->>'telefono',correo=p_datos->>'correo' WHERE "idPersona"=p_persona RETURNING "idPersona" INTO v_id;
 END IF;
 p_resultado=v_id; RETURN;
END $$;

CREATE OR REPLACE PROCEDURE public.sp_gestion_guardar(p_usuario integer,p_modulo text,p_id integer,p_datos jsonb,p_hash text,INOUT p_resultado jsonb) LANGUAGE plpgsql AS $$
DECLARE v_id integer; v_persona integer; v_item jsonb; v_nombre text; v_codigo text; v_rol integer; v_param integer;
BEGIN
 PERFORM public.fn_exigir(p_usuario,p_modulo,CASE WHEN p_id IS NULL THEN 'crear' ELSE 'editar' END);
 IF p_modulo='medicos' THEN
  IF p_id IS NOT NULL THEN SELECT "idPersona" INTO STRICT v_persona FROM public."Medico" WHERE "idMedico"=p_id FOR UPDATE; END IF;
  CALL public.sp_guardar_persona(p_datos,v_persona,v_persona);
  IF p_id IS NULL THEN INSERT INTO public."Medico"("idPersona",comision,activo) VALUES(v_persona,(p_datos->>'comision')::numeric,true) RETURNING "idMedico" INTO v_id;
  ELSE UPDATE public."Medico" SET comision=(p_datos->>'comision')::numeric WHERE "idMedico"=p_id RETURNING "idMedico" INTO v_id; END IF;
  DELETE FROM public."MedicoEspecialidad" WHERE "idMedico"=v_id;
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_datos->'especialidades') LOOP
   INSERT INTO public."MedicoEspecialidad"("idMedico","idEspecialidad",principal) VALUES(v_id,(v_item->>'idEspecialidad')::integer,(v_item->>'principal')::boolean);
  END LOOP;
 ELSIF p_modulo='examenes' THEN
  IF p_id IS NULL THEN INSERT INTO public."Examen"("idCategoriaExamen",codigo,nombre,indicaciones,"precioActual",activo) VALUES((p_datos->>'idCategoriaExamen')::integer,p_datos->>'codigo',p_datos->>'nombre',p_datos->>'indicaciones',(p_datos->>'precioActual')::numeric,true) RETURNING "idExamen" INTO v_id;
  ELSE UPDATE public."Examen" SET "idCategoriaExamen"=(p_datos->>'idCategoriaExamen')::integer,codigo=p_datos->>'codigo',nombre=p_datos->>'nombre',indicaciones=p_datos->>'indicaciones',"precioActual"=(p_datos->>'precioActual')::numeric WHERE "idExamen"=p_id RETURNING "idExamen" INTO v_id; END IF;
  IF v_id IS NULL THEN RAISE NO_DATA_FOUND; END IF;
  UPDATE public."ParametroExamen" SET activo=false WHERE "idExamen"=v_id;
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_datos->'parametros') LOOP
   v_param=nullif(v_item->>'idParametroExamen','')::integer;
   IF v_param IS NULL THEN INSERT INTO public."ParametroExamen"("idExamen",nombre,"tipoValor",unidad,"referenciaTexto",obligatorio,posicion,activo) VALUES(v_id,v_item->>'nombre',v_item->>'tipoValor',v_item->>'unidad',v_item->>'referenciaTexto',(v_item->>'obligatorio')::boolean,(v_item->>'posicion')::integer,(v_item->>'activo')::boolean) RETURNING "idParametroExamen" INTO v_param;
   ELSE UPDATE public."ParametroExamen" SET nombre=v_item->>'nombre',"tipoValor"=v_item->>'tipoValor',unidad=v_item->>'unidad',"referenciaTexto"=v_item->>'referenciaTexto',obligatorio=(v_item->>'obligatorio')::boolean,posicion=(v_item->>'posicion')::integer,activo=(v_item->>'activo')::boolean WHERE "idParametroExamen"=v_param AND "idExamen"=v_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Parámetro ajeno al examen' USING ERRCODE='22023'; END IF;
   END IF;
   IF v_item ? 'referencias' THEN CALL public.sp_guardar_referencias(p_usuario,v_param,v_item->'referencias'); END IF;
  END LOOP;
 ELSIF p_modulo='usuarios' THEN
  PERFORM pg_advisory_xact_lock(7319202602::bigint);
  IF p_id IS NOT NULL THEN SELECT "idPersona" INTO STRICT v_persona FROM public."Usuario" WHERE "idUsuario"=p_id FOR UPDATE; END IF;
  CALL public.sp_guardar_persona(p_datos,v_persona,v_persona);
  IF p_id IS NULL THEN
   IF p_hash IS NULL THEN RAISE EXCEPTION 'Falta contraseña' USING ERRCODE='22023'; END IF;
   INSERT INTO public."Usuario"("idPersona","nombreUsuario","contrasenaHash",activo,"creadoEn") VALUES(v_persona,p_datos->>'nombreUsuario',p_hash,true,localtimestamp) RETURNING "idUsuario" INTO v_id;
  ELSE UPDATE public."Usuario" SET "nombreUsuario"=p_datos->>'nombreUsuario' WHERE "idUsuario"=p_id RETURNING "idUsuario" INTO v_id; END IF;
  DELETE FROM public."UsuarioRol" WHERE "idUsuario"=v_id;
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_datos->'roles') LOOP
   SELECT "idRol" INTO STRICT v_rol FROM public."Rol" WHERE "idRol"=v_item::text::integer AND activo;
   INSERT INTO public."UsuarioRol"("idUsuario","idRol","asignadoEn") VALUES(v_id,v_rol,localtimestamp);
  END LOOP;
  IF NOT EXISTS(SELECT 1 FROM public."Usuario" u JOIN public."Persona" pe USING("idPersona") JOIN public."UsuarioRol" ur USING("idUsuario") JOIN public."Rol" r USING("idRol") WHERE u.activo AND pe.activo AND r.codigo='administrador' AND r.activo) THEN RAISE EXCEPTION 'Debe conservar un administrador activo' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM public."UsuarioRol" ur JOIN public."Rol" r USING("idRol") WHERE ur."idUsuario"=v_id AND r.codigo='paciente') THEN INSERT INTO public."Paciente"("idPersona","registradoEn",activo) VALUES(v_persona,localtimestamp,true) ON CONFLICT("idPersona") DO NOTHING; END IF;
 ELSIF p_modulo='roles' THEN
  IF EXISTS(SELECT 1 FROM public."Rol" WHERE "idRol"=p_id AND codigo='administrador') THEN RAISE EXCEPTION 'El rol administrador está protegido' USING ERRCODE='22023'; END IF;
  IF p_id IS NULL THEN INSERT INTO public."Rol"(codigo,nombre,descripcion,activo) VALUES(p_datos->>'codigo',p_datos->>'nombre',p_datos->>'descripcion',true) RETURNING "idRol" INTO v_id;
  ELSE UPDATE public."Rol" SET nombre=p_datos->>'nombre',descripcion=p_datos->>'descripcion' WHERE "idRol"=p_id RETURNING "idRol" INTO v_id; END IF;
  IF v_id IS NULL THEN RAISE NO_DATA_FOUND; END IF;
  DELETE FROM public."RolPermiso" WHERE "idRol"=v_id;
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_datos->'permisos') LOOP
   INSERT INTO public."RolPermiso"("idRol","idPermiso","asignadoEn") VALUES(v_id,v_item::text::integer,localtimestamp);
  END LOOP;
 ELSE RAISE EXCEPTION 'Módulo inválido' USING ERRCODE='22023'; END IF;
 IF v_id IS NULL THEN RAISE NO_DATA_FOUND; END IF;
 INSERT INTO public."Auditoria"("idUsuario",fecha,accion,entidad,"idRegistro","camposModificados") VALUES(p_usuario,localtimestamp,CASE WHEN p_id IS NULL THEN 'crear' ELSE 'editar' END,p_modulo,v_id::text,'Datos y relaciones del módulo');
 p_resultado=jsonb_build_object('id',v_id); RETURN;
END $$;

CREATE OR REPLACE PROCEDURE public.sp_gestion_estado(p_usuario integer,p_modulo text,p_id integer,p_activo boolean,INOUT p_resultado jsonb) LANGUAGE plpgsql AS $$
BEGIN
 PERFORM public.fn_exigir(p_usuario,p_modulo,'activar');
 IF p_modulo='medicos' THEN UPDATE public."Medico" SET activo=p_activo WHERE "idMedico"=p_id;
 ELSIF p_modulo='examenes' THEN UPDATE public."Examen" SET activo=p_activo WHERE "idExamen"=p_id;
 ELSIF p_modulo='usuarios' THEN
  PERFORM pg_advisory_xact_lock(7319202602::bigint);
  IF p_usuario=p_id THEN RAISE EXCEPTION 'No puedes desactivar tu cuenta' USING ERRCODE='22023'; END IF;
  UPDATE public."Usuario" SET activo=p_activo WHERE "idUsuario"=p_id;
  IF NOT EXISTS(SELECT 1 FROM public."Usuario" u JOIN public."Persona" pe USING("idPersona") JOIN public."UsuarioRol" ur USING("idUsuario") JOIN public."Rol" r USING("idRol") WHERE u.activo AND pe.activo AND r.codigo='administrador' AND r.activo) THEN RAISE EXCEPTION 'Debe conservar un administrador' USING ERRCODE='22023'; END IF;
 ELSIF p_modulo='roles' THEN UPDATE public."Rol" SET activo=p_activo WHERE "idRol"=p_id AND codigo<>'administrador';
 ELSE RAISE EXCEPTION 'Módulo inválido' USING ERRCODE='22023'; END IF;
 IF NOT FOUND THEN RAISE NO_DATA_FOUND; END IF;
 INSERT INTO public."Auditoria"("idUsuario",fecha,accion,entidad,"idRegistro","camposModificados") VALUES(p_usuario,localtimestamp,'estado',p_modulo,p_id::text,'Estado activo');
 p_resultado=jsonb_build_object('message','Estado actualizado.'); RETURN;
END $$;

CREATE OR REPLACE PROCEDURE public.sp_catalogo_agregar(p_usuario integer,p_modulo text,p_nombre text,INOUT p_resultado jsonb) LANGUAGE plpgsql AS $$
DECLARE v_id integer;
BEGIN
 PERFORM public.fn_exigir(p_usuario,p_modulo,'crear');
 IF p_modulo='medicos' THEN INSERT INTO public."Especialidad"(nombre) VALUES(p_nombre) RETURNING "idEspecialidad" INTO v_id;
 ELSIF p_modulo='examenes' THEN INSERT INTO public."CategoriaExamen"(nombre,activo) VALUES(p_nombre,true) RETURNING "idCategoriaExamen" INTO v_id;
 ELSE RAISE EXCEPTION 'Módulo inválido' USING ERRCODE='22023'; END IF;
 p_resultado=jsonb_build_object('id',v_id); RETURN;
END $$;

CREATE OR REPLACE FUNCTION public.fn_perfil(p_usuario integer) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT to_jsonb(pe)-'creadoEn'-'activo' FROM public."Persona" pe JOIN public."Usuario" u USING("idPersona") WHERE u."idUsuario"=p_usuario AND u.activo AND pe.activo;
$$;
CREATE OR REPLACE PROCEDURE public.sp_perfil_guardar(p_usuario integer,p_datos jsonb,INOUT p_resultado jsonb) LANGUAGE plpgsql AS $$
DECLARE v_persona integer; v_datos jsonb;
BEGIN
 SELECT p."idPersona",to_jsonb(p) INTO STRICT v_persona,v_datos FROM public."Usuario" u JOIN public."Persona" p USING("idPersona") WHERE u."idUsuario"=p_usuario AND u.activo FOR UPDATE OF p;
 -- La identificación se conserva para evitar cambios de identidad desde el autoservicio.
 v_datos=v_datos||p_datos||jsonb_build_object('tipoDocumento',v_datos->>'tipoDocumento','numeroDocumento',v_datos->>'numeroDocumento');
 CALL public.sp_guardar_persona(v_datos,v_persona,v_persona);
 INSERT INTO public."Auditoria"("idUsuario",fecha,accion,entidad,"idRegistro","camposModificados") VALUES(p_usuario,localtimestamp,'editar','Persona',v_persona::text,'Perfil personal');
 p_resultado=jsonb_build_object('message','Datos personales actualizados.'); RETURN;
END $$;

CREATE OR REPLACE PROCEDURE public.sp_laboratorio_guardar(p_usuario integer,p_datos jsonb,INOUT p_resultado jsonb) LANGUAGE plpgsql AS $$
DECLARE v_id integer;
BEGIN
 PERFORM public.fn_exigir(p_usuario,'laboratorio','editar');
 PERFORM pg_advisory_xact_lock(7319202603::bigint);
 SELECT "idLaboratorio" INTO v_id FROM public."Laboratorio" ORDER BY "idLaboratorio" LIMIT 1;
 IF v_id IS NULL THEN INSERT INTO public."Laboratorio"(nombre,ruc,direccion,telefono,correo,"zonaHoraria") VALUES(p_datos->>'nombre',p_datos->>'ruc',p_datos->>'direccion',p_datos->>'telefono',p_datos->>'correo',p_datos->>'zonaHoraria') RETURNING "idLaboratorio" INTO v_id;
 ELSE UPDATE public."Laboratorio" SET nombre=p_datos->>'nombre',ruc=p_datos->>'ruc',direccion=p_datos->>'direccion',telefono=p_datos->>'telefono',correo=p_datos->>'correo',"zonaHoraria"=p_datos->>'zonaHoraria' WHERE "idLaboratorio"=v_id; END IF;
 INSERT INTO public."Auditoria"("idUsuario",fecha,accion,entidad,"idRegistro","camposModificados") VALUES(p_usuario,localtimestamp,'editar','Laboratorio',v_id::text,'Identidad y contacto');
 p_resultado=jsonb_build_object('idLaboratorio',v_id); RETURN;
END $$;

CREATE OR REPLACE PROCEDURE public.sp_recuperacion_crear(p_usuario integer,p_hash text,INOUT p_resultado boolean) LANGUAGE plpgsql AS $$
BEGIN
 PERFORM 1 FROM public."Usuario" WHERE "idUsuario"=p_usuario AND activo FOR UPDATE;
 IF NOT FOUND THEN p_resultado=false; RETURN; END IF;
 UPDATE public."RecuperacionContrasena" SET "usadoEn"=localtimestamp WHERE "idUsuario"=p_usuario AND "usadoEn" IS NULL;
 INSERT INTO public."RecuperacionContrasena"("idUsuario","tokenHash","creadoEn","expiraEn") VALUES(p_usuario,p_hash,localtimestamp,localtimestamp+interval '10 minutes');
 p_resultado=true; RETURN;
END $$;
CREATE OR REPLACE PROCEDURE public.sp_recuperacion_cambiar(p_usuario integer,p_token text,p_hash text,INOUT p_resultado boolean) LANGUAGE plpgsql AS $$
DECLARE v_id integer;
BEGIN
 PERFORM 1 FROM public."Usuario" u JOIN public."Persona" p USING("idPersona") WHERE u."idUsuario"=p_usuario AND u.activo AND p.activo FOR UPDATE OF u;
 IF NOT FOUND THEN p_resultado=false; RETURN; END IF;
 UPDATE public."RecuperacionContrasena" SET "usadoEn"=localtimestamp WHERE "idUsuario"=p_usuario AND "tokenHash"=p_token AND "usadoEn" IS NULL AND "expiraEn">localtimestamp RETURNING "idRecuperacionContrasena" INTO v_id;
 IF v_id IS NULL THEN p_resultado=false; RETURN; END IF;
 UPDATE public."Usuario" SET "contrasenaHash"=p_hash WHERE "idUsuario"=p_usuario;
 UPDATE public."RecuperacionContrasena" SET "usadoEn"=localtimestamp WHERE "idUsuario"=p_usuario AND "usadoEn" IS NULL;
 INSERT INTO public."Auditoria"("idUsuario",fecha,accion,entidad,"idRegistro","camposModificados") VALUES(p_usuario,localtimestamp,'editar','Usuario',p_usuario::text,'Contraseña recuperada');
 p_resultado=true; RETURN;
END $$;
CREATE OR REPLACE PROCEDURE public.sp_cuenta_cambiar_clave(p_usuario integer,p_anterior text,p_nuevo text,INOUT p_resultado boolean) LANGUAGE plpgsql AS $$
BEGIN
 UPDATE public."Usuario" SET "contrasenaHash"=p_nuevo WHERE "idUsuario"=p_usuario AND "contrasenaHash"=p_anterior AND activo;
 IF NOT FOUND THEN p_resultado=false; RETURN; END IF;
 UPDATE public."RecuperacionContrasena" SET "usadoEn"=localtimestamp WHERE "idUsuario"=p_usuario AND "usadoEn" IS NULL;
 INSERT INTO public."Auditoria"("idUsuario",fecha,accion,entidad,"idRegistro","camposModificados") VALUES(p_usuario,localtimestamp,'editar','Usuario',p_usuario::text,'Contraseña actualizada');
 p_resultado=true; RETURN;
END $$;

CREATE OR REPLACE FUNCTION public.fn_laboratorio() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT to_jsonb(l)-'logo' FROM public."Laboratorio" l ORDER BY "idLaboratorio" LIMIT 1;
$$;
CREATE OR REPLACE FUNCTION public.fn_cuenta_por_correo(p_correo text)
RETURNS TABLE("idUsuario" integer,correo varchar) LANGUAGE sql STABLE AS $$
 SELECT u."idUsuario",p.correo FROM public."Usuario" u JOIN public."Persona" p USING("idPersona")
 WHERE lower(p.correo)=lower(p_correo) AND u.activo AND p.activo LIMIT 2;
$$;
CREATE OR REPLACE FUNCTION public.fn_cuenta_credencial(p_usuario integer) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT "contrasenaHash" FROM public."Usuario" WHERE "idUsuario"=p_usuario AND activo;
$$;

-- Sustitución de las funciones anteriores de escritura. No elimina tablas ni datos.
DROP FUNCTION IF EXISTS public.fn_guardar_persona(jsonb,integer);
DROP FUNCTION IF EXISTS public.fn_gestion_guardar(integer,text,integer,jsonb,text);
DROP FUNCTION IF EXISTS public.fn_gestion_estado(integer,text,integer,boolean);
DROP FUNCTION IF EXISTS public.fn_catalogo_agregar(integer,text,text);
DROP FUNCTION IF EXISTS public.fn_perfil_guardar(integer,jsonb);
DROP FUNCTION IF EXISTS public.fn_laboratorio_guardar(integer,jsonb);
DROP FUNCTION IF EXISTS public.fn_recuperacion_crear(integer,text);
DROP FUNCTION IF EXISTS public.fn_recuperacion_cambiar(integer,text,text);
DROP FUNCTION IF EXISTS public.fn_cuenta_cambiar_clave(integer,text,text);

COMMIT;
