CREATE OR REPLACE PROCEDURE public.sp_cargar_referencias_catalogo(p_usuario integer,p_catalogo jsonb,INOUT p_total integer)
LANGUAGE plpgsql AS $$
DECLARE v_item jsonb;v_parametro record;v_reglas jsonb;v_numero integer;
BEGIN
 PERFORM public.fn_exigir(p_usuario,'examenes','editar');p_total=0;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_catalogo->'parametros') LOOP
  FOR v_parametro IN SELECT pa."idParametroExamen",pa.unidad FROM public."ParametroExamen" pa JOIN public."Examen" e USING("idExamen") WHERE lower(pa.nombre)=lower(v_item->>'nombre') AND lower(coalesce(pa.unidad,''))=lower(v_item->>'unidad') AND pa.activo AND (NOT v_item ? 'examen' OR lower(e.nombre)=lower(v_item->>'examen')) LOOP
   IF EXISTS(SELECT 1 FROM public."ReferenciaParametro" WHERE "idParametroExamen"=v_parametro."idParametroExamen") THEN CONTINUE; END IF;
   IF EXISTS(SELECT 1 FROM public."ResultadoExamen" WHERE "idParametroExamen"=v_parametro."idParametroExamen") THEN CONTINUE; END IF;
   SELECT jsonb_agg(jsonb_build_object('fuente',v_item->>'fuente','metodo',v_item->>'metodo','tipoMuestra',v_item->>'tipoMuestra','unidad',v_parametro.unidad)||value) INTO v_reglas FROM jsonb_array_elements(v_item->'referencias');
   UPDATE public."ParametroExamen" SET "tipoValor"='numerico' WHERE "idParametroExamen"=v_parametro."idParametroExamen";
   CALL public.sp_guardar_referencias(p_usuario,v_parametro."idParametroExamen",v_reglas);
   v_numero=jsonb_array_length(v_reglas);p_total=p_total+v_numero;
  END LOOP;
 END LOOP;
END $$;
