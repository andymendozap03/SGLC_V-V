BEGIN;
ALTER TABLE public."Usuario" ADD COLUMN IF NOT EXISTS "fotoPerfil" bytea;
ALTER TABLE public."Laboratorio" ADD COLUMN IF NOT EXISTS logo bytea;

CREATE OR REPLACE FUNCTION public.fn_imagen(p_clase text,p_identificador integer,p_usuario integer)
RETURNS bytea LANGUAGE plpgsql STABLE AS $$
BEGIN
 IF p_clase='perfil' THEN
  IF p_usuario IS DISTINCT FROM p_identificador THEN
   RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501';
  END IF;
  RETURN (SELECT u."fotoPerfil" FROM public."Usuario" u JOIN public."Persona" p USING("idPersona")
   WHERE u."idUsuario"=p_identificador AND u.activo AND p.activo);
 ELSIF p_clase='laboratorio' THEN
  RETURN (SELECT l.logo FROM public."Laboratorio" l WHERE l."idLaboratorio"=p_identificador);
 END IF;
 RAISE EXCEPTION 'Clase de imagen inválida' USING ERRCODE='22023';
END $$;

CREATE OR REPLACE PROCEDURE public.sp_guardar_imagen(p_usuario integer,p_clase text,p_identificador integer,p_imagen bytea)
LANGUAGE plpgsql AS $$
BEGIN
 IF p_imagen IS NOT NULL AND (octet_length(p_imagen)>2097152 OR substring(p_imagen FROM 1 FOR 8)<>decode('89504e470d0a1a0a','hex')) THEN
  RAISE EXCEPTION 'Imagen PNG inválida o demasiado grande' USING ERRCODE='22023';
 END IF;
 IF p_clase='perfil' THEN
  IF p_usuario IS DISTINCT FROM p_identificador THEN
   RAISE EXCEPTION 'Sin permiso' USING ERRCODE='42501';
  END IF;
  UPDATE public."Usuario" u SET "fotoPerfil"=p_imagen
   WHERE u."idUsuario"=p_identificador AND u.activo
    AND EXISTS(SELECT 1 FROM public."Persona" p WHERE p."idPersona"=u."idPersona" AND p.activo);
 ELSIF p_clase='laboratorio' THEN
  PERFORM public.fn_exigir(p_usuario,'laboratorio','editar');
  UPDATE public."Laboratorio" SET logo=p_imagen WHERE "idLaboratorio"=p_identificador;
 ELSE
  RAISE EXCEPTION 'Clase de imagen inválida' USING ERRCODE='22023';
 END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'Registro no encontrado' USING ERRCODE='P0002'; END IF;
END $$;
COMMENT ON COLUMN public."Usuario"."fotoPerfil" IS 'Foto de perfil normalizada en PNG; almacenamiento binario.';
COMMENT ON COLUMN public."Laboratorio".logo IS 'Logo del laboratorio normalizado en PNG; almacenamiento binario.';
COMMIT;
