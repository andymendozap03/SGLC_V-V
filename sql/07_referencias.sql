BEGIN;
CREATE OR REPLACE FUNCTION public.fn_condiciones_referencia_validas(p jsonb,p_contexto boolean DEFAULT false)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE k text; v jsonb; n numeric;
BEGIN
 IF p IS NULL OR jsonb_typeof(p)<>'object' THEN RETURN false; END IF;
 FOR k,v IN SELECT * FROM jsonb_each(p) LOOP
  IF k IN ('embarazo','ayuno') THEN
   IF jsonb_typeof(v)<>'boolean' THEN RETURN false; END IF;
  ELSIF (p_contexto AND k='edadGestacionalSemanas') OR (NOT p_contexto AND k IN ('edadGestacionalDesde','edadGestacionalHasta')) THEN
   IF jsonb_typeof(v) NOT IN ('number','string') OR trim(both '"' from v::text) !~ '^[0-9]+(\.[0-9]{1,4})?$' THEN RETURN false; END IF;
   n=trim(both '"' from v::text)::numeric;
   IF n<0 OR n>60 THEN RETURN false; END IF;
  ELSE RETURN false;
  END IF;
 END LOOP;
 IF NOT p_contexto AND p ? 'edadGestacionalDesde' AND p ? 'edadGestacionalHasta' AND (p->>'edadGestacionalDesde')::numeric >= (p->>'edadGestacionalHasta')::numeric THEN RETURN false; END IF;
 IF NOT p_contexto AND (p ? 'edadGestacionalDesde' OR p ? 'edadGestacionalHasta') AND coalesce(p->>'embarazo','')<>'true' THEN RETURN false; END IF;
 RETURN true;
EXCEPTION WHEN OTHERS THEN RETURN false;
END $$;

CREATE TABLE IF NOT EXISTS public."ReferenciaParametro" (
 "idReferenciaParametro" INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 "idParametroExamen" INTEGER NOT NULL REFERENCES public."ParametroExamen"("idParametroExamen"),
 "sexoAplicable" VARCHAR(10) NOT NULL DEFAULT 'ambos' CHECK ("sexoAplicable" IN ('ambos','masculino','femenino')),
 "edadDesde" INTEGER CHECK ("edadDesde" BETWEEN 0 AND 60000),
 "edadHasta" INTEGER CHECK ("edadHasta" BETWEEN 0 AND 60000),
 "unidadEdad" VARCHAR(5) NOT NULL CHECK ("unidadEdad" IN ('dias','meses','anios')),
 "tipoReferencia" VARCHAR(10) NOT NULL DEFAULT 'intervalo' CHECK ("tipoReferencia" IN ('intervalo','decision','critico')),
 "limiteInferior" DECIMAL(16,4),
 "limiteSuperior" DECIMAL(16,4),
 "incluyeInferior" BOOLEAN NOT NULL DEFAULT true,
 "incluyeSuperior" BOOLEAN NOT NULL DEFAULT true,
 "referenciaTexto" VARCHAR(1000) NOT NULL DEFAULT '',
 "unidad" VARCHAR(40) NOT NULL DEFAULT '',
 "metodo" VARCHAR(150) NOT NULL DEFAULT '',
 "tipoMuestra" VARCHAR(100) NOT NULL DEFAULT '',
 "condiciones" JSONB NOT NULL DEFAULT '{}',
 "vigenteDesde" DATE,
 "vigenteHasta" DATE,
 "fuente" VARCHAR(500) NOT NULL CHECK (length(trim(fuente))>0),
 "activo" BOOLEAN NOT NULL DEFAULT true,
 "creadoEn" TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT localtimestamp,
 CHECK ("edadDesde" IS NULL OR "edadHasta" IS NULL OR "edadDesde"<"edadHasta"),
 CHECK ("vigenteDesde" IS NULL OR "vigenteHasta" IS NULL OR "vigenteDesde"<"vigenteHasta"),
 CHECK ("limiteInferior" IS NULL OR "limiteInferior" BETWEEN -999999999999.9999 AND 999999999999.9999),
 CHECK ("limiteSuperior" IS NULL OR "limiteSuperior" BETWEEN -999999999999.9999 AND 999999999999.9999),
 CHECK ("limiteInferior" IS NULL OR "limiteSuperior" IS NULL OR "limiteInferior"<"limiteSuperior" OR ("limiteInferior"="limiteSuperior" AND "incluyeInferior" AND "incluyeSuperior")),
 CHECK ("limiteInferior" IS NOT NULL OR "limiteSuperior" IS NOT NULL OR length(trim("referenciaTexto"))>0),
 CHECK (jsonb_typeof(condiciones)='object' AND condiciones - ARRAY['embarazo','ayuno','edadGestacionalDesde','edadGestacionalHasta']::text[]='{}'::jsonb)
);
CREATE INDEX IF NOT EXISTS "ix_ReferenciaParametro_parametro" ON public."ReferenciaParametro"("idParametroExamen") WHERE activo;
ALTER TABLE public."ResultadoExamen" ADD COLUMN IF NOT EXISTS "idReferenciaParametro" integer;
ALTER TABLE public."ResultadoExamen" ADD COLUMN IF NOT EXISTS "referenciaAplicada" jsonb;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='fk_ResultadoExamen_ReferenciaParametro' AND conrelid='public."ResultadoExamen"'::regclass) THEN
  ALTER TABLE public."ResultadoExamen" ADD CONSTRAINT "fk_ResultadoExamen_ReferenciaParametro" FOREIGN KEY ("idReferenciaParametro") REFERENCES public."ReferenciaParametro"("idReferenciaParametro");
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='ck_ReferenciaParametro_condiciones' AND conrelid='public."ReferenciaParametro"'::regclass) THEN
  ALTER TABLE public."ReferenciaParametro" ADD CONSTRAINT "ck_ReferenciaParametro_condiciones" CHECK(public.fn_condiciones_referencia_validas(condiciones));
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.fn_documento_referencia(p public."ReferenciaParametro")
RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT (to_jsonb(p)-'idParametroExamen'-'activo'-'creadoEn') || jsonb_build_object(
 'limiteInferior',p."limiteInferior"::text,'limiteSuperior',p."limiteSuperior"::text);
$$;

CREATE OR REPLACE FUNCTION public.fn_referencias_parametro(p_parametro integer)
RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT coalesce(jsonb_agg(public.fn_documento_referencia(r) ORDER BY r."idReferenciaParametro"),'[]'::jsonb)
 FROM public."ReferenciaParametro" r WHERE r."idParametroExamen"=p_parametro AND r.activo;
$$;

CREATE OR REPLACE PROCEDURE public.sp_guardar_referencias(p_usuario integer,p_parametro integer,p_referencias jsonb)
LANGUAGE plpgsql AS $$
DECLARE v_item jsonb; v_nueva public."ReferenciaParametro"; v_anterior public."ReferenciaParametro";
 v_tipo text; v_id integer; v_ids integer[]='{}'; v_criterios jsonb='[]'; v_criterio jsonb;
BEGIN
 PERFORM public.fn_exigir(p_usuario,'examenes','editar');
 IF jsonb_typeof(p_referencias) IS DISTINCT FROM 'array' OR jsonb_array_length(p_referencias)>100 THEN RAISE EXCEPTION 'Referencias inválidas' USING ERRCODE='22023'; END IF;
 SELECT "tipoValor" INTO STRICT v_tipo FROM public."ParametroExamen" WHERE "idParametroExamen"=p_parametro FOR UPDATE;
 UPDATE public."ReferenciaParametro" SET activo=false WHERE "idParametroExamen"=p_parametro AND activo;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_referencias) LOOP
  IF jsonb_typeof(v_item)<>'object' OR v_item - ARRAY['idReferenciaParametro','sexoAplicable','edadDesde','edadHasta','unidadEdad','tipoReferencia','limiteInferior','limiteSuperior','incluyeInferior','incluyeSuperior','referenciaTexto','unidad','metodo','tipoMuestra','condiciones','vigenteDesde','vigenteHasta','fuente']::text[] <> '{}'::jsonb THEN RAISE EXCEPTION 'Referencia inválida' USING ERRCODE='22023'; END IF;
  v_nueva=jsonb_populate_record(NULL::public."ReferenciaParametro",jsonb_build_object('sexoAplicable','ambos','unidadEdad','anios','tipoReferencia','intervalo','incluyeInferior',true,'incluyeSuperior',true,'referenciaTexto','','unidad','','metodo','','tipoMuestra','','condiciones','{}'::jsonb)||v_item);
  IF NOT public.fn_condiciones_referencia_validas(v_nueva.condiciones) THEN RAISE EXCEPTION 'Condiciones inválidas' USING ERRCODE='22023'; END IF;
  IF (v_tipo='texto' AND (coalesce(trim(v_nueva."referenciaTexto"),'')='' OR v_nueva."limiteInferior" IS NOT NULL OR v_nueva."limiteSuperior" IS NOT NULL)) OR
     (v_tipo='numerico' AND v_nueva."limiteInferior" IS NULL AND v_nueva."limiteSuperior" IS NULL) THEN RAISE EXCEPTION 'Referencia incompatible con el tipo de parámetro' USING ERRCODE='22023'; END IF;
  v_id=v_nueva."idReferenciaParametro";
  IF v_id IS NOT NULL THEN
   IF v_id=ANY(v_ids) THEN RAISE EXCEPTION 'Referencia duplicada' USING ERRCODE='22023'; END IF;
   v_ids=array_append(v_ids,v_id);
   SELECT * INTO STRICT v_anterior FROM public."ReferenciaParametro" WHERE "idReferenciaParametro"=v_id AND "idParametroExamen"=p_parametro FOR UPDATE;
  END IF;
  v_criterio=public.fn_documento_referencia(v_nueva)-ARRAY['idReferenciaParametro','limiteInferior','limiteSuperior','incluyeInferior','incluyeSuperior','referenciaTexto','fuente']::text[];
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(v_criterios) x WHERE x.value=v_criterio) THEN RAISE EXCEPTION 'Criterios de referencia duplicados' USING ERRCODE='22023'; END IF;
  v_criterios=v_criterios||jsonb_build_array(v_criterio);
  IF v_id IS NOT NULL AND public.fn_documento_referencia(v_anterior)=public.fn_documento_referencia(v_nueva) THEN
   UPDATE public."ReferenciaParametro" SET activo=true WHERE "idReferenciaParametro"=v_id;
  ELSE
   INSERT INTO public."ReferenciaParametro"("idParametroExamen","sexoAplicable","edadDesde","edadHasta","unidadEdad","tipoReferencia","limiteInferior","limiteSuperior","incluyeInferior","incluyeSuperior","referenciaTexto",unidad,metodo,"tipoMuestra",condiciones,"vigenteDesde","vigenteHasta",fuente)
   VALUES(p_parametro,v_nueva."sexoAplicable",v_nueva."edadDesde",v_nueva."edadHasta",v_nueva."unidadEdad",v_nueva."tipoReferencia",v_nueva."limiteInferior",v_nueva."limiteSuperior",v_nueva."incluyeInferior",v_nueva."incluyeSuperior",v_nueva."referenciaTexto",v_nueva.unidad,v_nueva.metodo,v_nueva."tipoMuestra",v_nueva.condiciones,v_nueva."vigenteDesde",v_nueva."vigenteHasta",v_nueva.fuente);
  END IF;
 END LOOP;
 INSERT INTO public."Auditoria"("idUsuario",fecha,accion,entidad,"idRegistro","camposModificados") VALUES(p_usuario,localtimestamp,'editar','referencias',p_parametro::text,'Configuración de referencias del parámetro');
EXCEPTION WHEN check_violation OR not_null_violation OR invalid_text_representation OR numeric_value_out_of_range OR datetime_field_overflow OR no_data_found THEN
 RAISE EXCEPTION 'Configuración de referencias inválida' USING ERRCODE='22023';
END $$;

CREATE OR REPLACE FUNCTION public.fn_evaluar_referencia(p_usuario integer,p_parametro integer,p_datos jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
DECLARE r public."ReferenciaParametro"; v_nacimiento date; v_muestra date; v_desde date; v_hasta date;
 v_completa boolean; v_incompletas integer=0; v_total integer=0; v_elegida jsonb; k text; v_contexto jsonb; v_semanas numeric;
BEGIN
 PERFORM public.fn_exigir(p_usuario,'examenes','consultar');
 v_nacimiento=(p_datos->>'fechaNacimiento')::date; v_muestra=(p_datos->>'fechaMuestra')::date;
 v_contexto=coalesce(p_datos->'contexto','{}'::jsonb);
 IF v_nacimiento IS NULL OR v_muestra IS NULL OR v_nacimiento>v_muestra OR (p_datos->>'sexo') IS NULL OR (p_datos->>'sexo') NOT IN ('masculino','femenino') OR NOT public.fn_condiciones_referencia_validas(v_contexto,true) OR coalesce(p_datos->>'tipoReferencia','intervalo') NOT IN ('intervalo','decision','critico') THEN RAISE EXCEPTION 'Contexto inválido' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public."ParametroExamen" pa JOIN public."Examen" e USING("idExamen") WHERE pa."idParametroExamen"=p_parametro AND pa.activo AND e.activo) THEN RAISE EXCEPTION 'Parámetro no disponible' USING ERRCODE='P0002'; END IF;
 <<referencias>>
 FOR r IN SELECT * FROM public."ReferenciaParametro" WHERE "idParametroExamen"=p_parametro AND activo AND "tipoReferencia"=coalesce(p_datos->>'tipoReferencia','intervalo') AND "sexoAplicable" IN ('ambos',p_datos->>'sexo') AND ("vigenteDesde" IS NULL OR "vigenteDesde"<=v_muestra) AND ("vigenteHasta" IS NULL OR v_muestra<"vigenteHasta") LOOP
  v_desde=CASE WHEN r."unidadEdad"='dias' THEN v_nacimiento+r."edadDesde" WHEN r."unidadEdad"='meses' THEN (v_nacimiento+make_interval(months=>r."edadDesde"))::date ELSE (v_nacimiento+make_interval(years=>r."edadDesde"))::date END;
  v_hasta=CASE WHEN r."unidadEdad"='dias' THEN v_nacimiento+r."edadHasta" WHEN r."unidadEdad"='meses' THEN (v_nacimiento+make_interval(months=>r."edadHasta"))::date ELSE (v_nacimiento+make_interval(years=>r."edadHasta"))::date END;
  IF (v_desde IS NOT NULL AND v_muestra<v_desde) OR (v_hasta IS NOT NULL AND v_muestra>=v_hasta) THEN CONTINUE; END IF;
  v_completa=true;
  FOREACH k IN ARRAY ARRAY['unidad','metodo','tipoMuestra'] LOOP
   IF coalesce(to_jsonb(r)->>k,'')<>'' THEN
    IF coalesce(p_datos->>k,'')='' THEN v_completa=false;
    ELSIF (to_jsonb(r)->>k)<>(p_datos->>k) THEN CONTINUE referencias; END IF;
   ELSIF k='unidad' AND coalesce(p_datos->>k,'')<>'' THEN CONTINUE referencias;
   END IF;
  END LOOP;
  FOREACH k IN ARRAY ARRAY['embarazo','ayuno'] LOOP
   IF r.condiciones ? k THEN
    IF NOT v_contexto ? k THEN v_completa=false;
    ELSIF r.condiciones->k <> v_contexto->k THEN CONTINUE referencias; END IF;
   END IF;
  END LOOP;
  IF r.condiciones ? 'edadGestacionalDesde' OR r.condiciones ? 'edadGestacionalHasta' THEN
   IF NOT v_contexto ? 'edadGestacionalSemanas' THEN v_completa=false;
   ELSE
    v_semanas=(v_contexto->>'edadGestacionalSemanas')::numeric;
    IF (r.condiciones ? 'edadGestacionalDesde' AND v_semanas<(r.condiciones->>'edadGestacionalDesde')::numeric) OR (r.condiciones ? 'edadGestacionalHasta' AND v_semanas>=(r.condiciones->>'edadGestacionalHasta')::numeric) THEN CONTINUE; END IF;
   END IF;
  END IF;
  IF v_completa THEN v_total=v_total+1; v_elegida=public.fn_documento_referencia(r);
  ELSE v_incompletas=v_incompletas+1; END IF;
 END LOOP;
 IF v_incompletas>0 THEN RETURN jsonb_build_object('estado','datos_incompletos','coincidencias',v_total,'pendientes',v_incompletas,'referencia',NULL,'message','Faltan condiciones, unidad, método o tipo de muestra para decidir.'); END IF;
 IF v_total=0 THEN RETURN jsonb_build_object('estado','sin_coincidencia','coincidencias',0,'referencia',NULL,'message','No hay una referencia configurada para estos datos.'); END IF;
 IF v_total>1 THEN RETURN jsonb_build_object('estado','ambigua','coincidencias',v_total,'referencia',NULL,'message','Coinciden varias referencias. Revisa sus edades, vigencias y condiciones.'); END IF;
 RETURN jsonb_build_object('estado','seleccionada','coincidencias',1,'referencia',v_elegida,'message','Referencia seleccionada.');
END $$;

CREATE OR REPLACE PROCEDURE public.sp_aplicar_referencia_resultado(p_usuario integer,p_resultado integer,p_fecha_muestra date,p_contexto jsonb,INOUT p_referencia jsonb)
LANGUAGE plpgsql AS $$
DECLARE v_resultado public."ResultadoExamen"; v_persona public."Persona"; v_datos jsonb; v_evaluacion jsonb; v_metadatos jsonb;
BEGIN
 PERFORM public.fn_exigir(p_usuario,'examenes','editar');
 SELECT * INTO STRICT v_resultado FROM public."ResultadoExamen" WHERE "idResultadoExamen"=p_resultado FOR UPDATE;
 IF v_resultado."referenciaAplicada" IS NOT NULL THEN RAISE EXCEPTION 'El resultado ya conserva su referencia histórica' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM public."DetalleSolicitud" d JOIN public."Orden" o USING("idSolicitudExamen") JOIN public."InformeResultado" i USING("idOrden") WHERE d."idDetalleSolicitud"=v_resultado."idDetalleSolicitud" AND (i."revisadoEn" IS NOT NULL OR i."publicadoEn" IS NOT NULL OR lower(i.estado) NOT IN ('borrador','pendiente'))) THEN RAISE EXCEPTION 'El informe ya fue revisado o publicado' USING ERRCODE='22023'; END IF;
 SELECT pe.* INTO STRICT v_persona FROM public."DetalleSolicitud" d JOIN public."SolicitudExamen" s USING("idSolicitudExamen") JOIN public."Paciente" pa USING("idPaciente") JOIN public."Persona" pe USING("idPersona") WHERE d."idDetalleSolicitud"=v_resultado."idDetalleSolicitud";
 v_metadatos=coalesce(p_contexto,'{}'::jsonb);
 IF jsonb_typeof(v_metadatos)<>'object' OR v_metadatos-ARRAY['metodo','tipoMuestra','contexto']::text[]<>'{}'::jsonb THEN RAISE EXCEPTION 'Contexto inválido' USING ERRCODE='22023'; END IF;
 v_datos=v_metadatos||jsonb_build_object('fechaNacimiento',v_persona."fechaNacimiento",'fechaMuestra',p_fecha_muestra,'sexo',v_persona.sexo,'unidad',coalesce(v_resultado.unidad,''),'tipoReferencia','intervalo');
 v_evaluacion=public.fn_evaluar_referencia(p_usuario,v_resultado."idParametroExamen",v_datos);
 IF v_evaluacion->>'estado'<>'seleccionada' THEN RAISE EXCEPTION 'La referencia requiere revisión: %',v_evaluacion->>'estado' USING ERRCODE='22023'; END IF;
 p_referencia=jsonb_build_object('version',1,'regla',v_evaluacion->'referencia','aplicacion',v_datos,'aplicadaEn',localtimestamp);
 UPDATE public."ResultadoExamen" SET "idReferenciaParametro"=(v_evaluacion->'referencia'->>'idReferenciaParametro')::integer,"referenciaAplicada"=p_referencia WHERE "idResultadoExamen"=p_resultado;
 INSERT INTO public."Auditoria"("idUsuario",fecha,accion,entidad,"idRegistro","camposModificados") VALUES(p_usuario,localtimestamp,'editar','referenciaResultado',p_resultado::text,'Referencia histórica aplicada');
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

-- Las referencias anteriores son texto histórico, no rangos inferidos.
UPDATE public."ResultadoExamen" SET "referenciaAplicada"=jsonb_build_object('version',1,'origen','texto_anterior','referenciaTexto',"referenciaTexto",'unidad',unidad)
 WHERE "referenciaAplicada" IS NULL AND coalesce(trim("referenciaTexto"),'')<>'';
COMMENT ON COLUMN public."ResultadoExamen"."referenciaAplicada" IS 'Copia histórica de la referencia y contexto utilizados; no recalcular desde el catálogo.';
COMMENT ON TABLE public."ReferenciaParametro" IS 'Reglas por parámetro. Edades y vigencias tienen fin exclusivo; las modificaciones conservan versiones anteriores inactivas.';
COMMIT;
