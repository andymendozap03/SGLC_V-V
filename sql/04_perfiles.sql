-- Contextos de acceso y dashboard. Se conservan las tablas existentes.
BEGIN;
CREATE OR REPLACE FUNCTION public.fn_usuario_sesion(p_usuario integer) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 WITH roles AS (
  SELECT r.* FROM public."UsuarioRol" ur JOIN public."Rol" r USING("idRol") WHERE ur."idUsuario"=p_usuario AND r.activo
 ), permisos AS (
  SELECT DISTINCT r.codigo rol,m.codigo modulo,a.codigo accion,p.alcance FROM roles r JOIN public."RolPermiso" rp USING("idRol") JOIN public."Permiso" p USING("idPermiso") JOIN public."Modulo" m USING("idModulo") JOIN public."Accion" a USING("idAccion") WHERE p.activo AND m.activo
 )
 SELECT jsonb_build_object('idUsuario',u."idUsuario",'idPersona',u."idPersona",'nombreUsuario',u."nombreUsuario",'nombres',pe.nombres,'apellidos',pe.apellidos,
 'roles',coalesce((SELECT jsonb_agg(nombre ORDER BY nombre) FROM roles),'[]'),
 'rolesDetalle',coalesce((SELECT jsonb_agg(jsonb_build_object('codigo',codigo,'nombre',nombre) ORDER BY nombre) FROM roles),'[]'),
 'permisos',coalesce((SELECT jsonb_agg(obj) FROM (SELECT DISTINCT jsonb_build_object('modulo',modulo,'accion',accion,'alcance',alcance) obj FROM permisos) p),'[]'),
 'permisosPorPerfil',jsonb_build_object(
  'personal',coalesce((SELECT jsonb_agg(obj) FROM (SELECT DISTINCT jsonb_build_object('modulo',modulo,'accion',accion,'alcance',alcance) obj FROM permisos WHERE rol<>'paciente') p),'[]'),
  'paciente',coalesce((SELECT jsonb_agg(obj) FROM (SELECT DISTINCT jsonb_build_object('modulo',modulo,'accion',accion,'alcance','propios') obj FROM permisos WHERE rol='paciente' AND modulo='pacientes' AND accion IN ('consultar','editar')) p),'[]')))
 FROM public."Usuario" u JOIN public."Persona" pe USING("idPersona") WHERE u."idUsuario"=p_usuario AND u.activo AND pe.activo;
$$;

CREATE OR REPLACE FUNCTION public.fn_buscar_pacientes_propios(p_usuario integer,p_busqueda text,p_pagina integer,p_estado text) RETURNS jsonb LANGUAGE sql STABLE AS $$
 WITH datos AS (
  SELECT public.fn_obtener_paciente(p_usuario,pa."idPaciente") obj FROM public."Paciente" pa JOIN public."Persona" pe USING("idPersona") JOIN public."Usuario" u ON u."idPersona"=pa."idPersona"
  WHERE u."idUsuario"=p_usuario AND (pe.nombres||' '||pe.apellidos||' '||pe."numeroDocumento") ILIKE '%'||p_busqueda||'%' AND (p_estado='todos' OR pa.activo=(p_estado='activos'))
 ) SELECT jsonb_build_object('total',count(obj),'items',CASE WHEN p_pagina=1 THEN coalesce(jsonb_agg(obj) FILTER(WHERE obj IS NOT NULL),'[]') ELSE '[]'::jsonb END) FROM datos;
$$;
CREATE OR REPLACE FUNCTION public.fn_obtener_paciente_propio(p_usuario integer,p_paciente integer) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT public.fn_obtener_paciente(p_usuario,pa."idPaciente") FROM public."Paciente" pa JOIN public."Usuario" u USING("idPersona") WHERE u."idUsuario"=p_usuario AND pa."idPaciente"=p_paciente;
$$;
CREATE OR REPLACE PROCEDURE public.sp_guardar_paciente_propio(p_usuario integer,p_paciente integer,p_datos jsonb,INOUT p_resultado integer) LANGUAGE plpgsql AS $$
DECLARE v_id integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public."Paciente" pa JOIN public."Usuario" u USING("idPersona") WHERE u."idUsuario"=p_usuario AND pa."idPaciente"=p_paciente) THEN RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501'; END IF;
 CALL public.sp_guardar_paciente(p_usuario,p_paciente,p_datos,v_id);
 p_resultado=v_id; RETURN;
END $$;

CREATE OR REPLACE FUNCTION public.fn_dashboard(p_usuario integer,p_perfil text,p_modulos jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
DECLARE v_cifras jsonb='[]'; v_actividad jsonb; v_modulo text; v_total bigint; v_activos bigint; v_paciente integer;
BEGIN
 IF p_perfil='paciente' THEN
  SELECT pa."idPaciente" INTO v_paciente FROM public."Paciente" pa JOIN public."Usuario" u USING("idPersona") WHERE u."idUsuario"=p_usuario;
  v_cifras=jsonb_build_array(
   jsonb_build_object('codigo','solicitudes','nombre','Solicitudes','total',(SELECT count(*) FROM public."SolicitudExamen" WHERE "idPaciente"=v_paciente),'icono','File'),
   jsonb_build_object('codigo','seguimiento','nombre','En seguimiento','total',(SELECT count(*) FROM public."SolicitudExamen" WHERE "idPaciente"=v_paciente AND lower(estado) NOT IN ('finalizada','completada','publicada','anulada','cancelada')),'icono','Chart'),
   jsonb_build_object('codigo','resultados','nombre','Informes publicados','total',(SELECT count(*) FROM public."InformeResultado" i JOIN public."Orden" o USING("idOrden") JOIN public."SolicitudExamen" s USING("idSolicitudExamen") WHERE s."idPaciente"=v_paciente AND lower(i.estado)='publicado'),'icono','Flask'));
 ELSE
  FOR v_modulo IN SELECT jsonb_array_elements_text(p_modulos) LOOP
   PERFORM public.fn_exigir(p_usuario,v_modulo,'consultar');
   IF v_modulo='pacientes' THEN SELECT count(*),count(*) FILTER(WHERE activo) INTO v_total,v_activos FROM public."Paciente";
   ELSIF v_modulo='medicos' THEN SELECT count(*),count(*) FILTER(WHERE activo) INTO v_total,v_activos FROM public."Medico";
   ELSIF v_modulo='examenes' THEN SELECT count(*),count(*) FILTER(WHERE activo) INTO v_total,v_activos FROM public."Examen";
   ELSIF v_modulo='usuarios' THEN SELECT count(*),count(*) FILTER(WHERE activo) INTO v_total,v_activos FROM public."Usuario";
   ELSE CONTINUE;
   END IF;
   v_cifras=v_cifras||jsonb_build_array(jsonb_build_object('codigo',v_modulo,'total',v_total,'activos',v_activos));
  END LOOP;
 END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.fecha DESC),'[]') INTO v_actividad FROM (SELECT fecha,accion,entidad FROM public."Auditoria" WHERE "idUsuario"=p_usuario ORDER BY fecha DESC,"idAuditoria" DESC LIMIT 6) a;
 RETURN jsonb_build_object('cifras',v_cifras,'actividad',v_actividad);
END $$;
DROP FUNCTION IF EXISTS public.fn_guardar_paciente_propio(integer,integer,jsonb);
COMMIT;
