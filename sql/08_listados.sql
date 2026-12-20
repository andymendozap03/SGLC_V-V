BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS "ix_Persona_busqueda" ON public."Persona" USING gin ((lower(nombres||' '||apellidos||' '||"numeroDocumento")) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "ix_Usuario_nombre_busqueda" ON public."Usuario" USING gin ((lower("nombreUsuario")) gin_trgm_ops);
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

COMMIT;
