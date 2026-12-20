CREATE OR REPLACE PROCEDURE public.sp_cargar_pacientes(p_usuario integer,p_datos jsonb,p_hash text,INOUT p_resultado jsonb)
LANGUAGE plpgsql AS $$
DECLARE v_personas integer;v_pacientes integer;v_usuarios integer;v_rol integer;
BEGIN
 PERFORM public.fn_exigir(p_usuario,'usuarios','crear');
 PERFORM public.fn_exigir(p_usuario,'pacientes','crear');
 IF jsonb_typeof(p_datos) IS DISTINCT FROM 'array' OR jsonb_array_length(p_datos)>2000 OR p_hash !~ '^\$2[aby]\$12\$' THEN RAISE EXCEPTION 'Lote inválido' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_datos) d WHERE d->>'correo' NOT LIKE '%@example.test' OR d->>'nombreUsuario' !~ '^[a-z0-9._-]{3,50}$' OR NOT public.fn_cedula_ecuador_valida(d->>'numeroDocumento')) THEN RAISE EXCEPTION 'El lote debe contener cuentas de prueba y documentos válidos' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_datos) d JOIN public."Persona" pe ON pe."tipoDocumento"='cedula' AND pe."numeroDocumento"=d->>'numeroDocumento' JOIN public."Usuario" u USING("idPersona") JOIN public."UsuarioRol" ur USING("idUsuario") JOIN public."Rol" r USING("idRol") WHERE r.codigo<>'paciente') THEN RAISE EXCEPTION 'No se permite modificar cuentas del personal' USING ERRCODE='22023'; END IF;
 SELECT "idRol" INTO STRICT v_rol FROM public."Rol" WHERE codigo='paciente' AND activo;
 INSERT INTO public."Persona"("tipoDocumento","numeroDocumento",nombres,apellidos,"fechaNacimiento",sexo,direccion,telefono,correo,"creadoEn",activo)
 SELECT 'cedula',d->>'numeroDocumento',d->>'nombres',d->>'apellidos',(d->>'fechaNacimiento')::date,d->>'sexo',d->>'direccion',d->>'telefono',d->>'correo',localtimestamp,(d->>'activo')::boolean FROM jsonb_array_elements(p_datos) d
 ON CONFLICT("tipoDocumento","numeroDocumento") DO NOTHING;
 GET DIAGNOSTICS v_personas=ROW_COUNT;
 INSERT INTO public."Paciente"("idPersona","registradoEn",activo)
 SELECT pe."idPersona",localtimestamp,(d->>'activo')::boolean FROM jsonb_array_elements(p_datos) d JOIN public."Persona" pe ON pe."tipoDocumento"='cedula' AND pe."numeroDocumento"=d->>'numeroDocumento'
 ON CONFLICT("idPersona") DO NOTHING;
 GET DIAGNOSTICS v_pacientes=ROW_COUNT;
 INSERT INTO public."Usuario"("idPersona","nombreUsuario","contrasenaHash",activo,"creadoEn")
 SELECT pe."idPersona",d->>'nombreUsuario',p_hash,(d->>'activo')::boolean,localtimestamp FROM jsonb_array_elements(p_datos) d JOIN public."Persona" pe ON pe."tipoDocumento"='cedula' AND pe."numeroDocumento"=d->>'numeroDocumento'
 ON CONFLICT("idPersona") DO NOTHING;
 GET DIAGNOSTICS v_usuarios=ROW_COUNT;
 INSERT INTO public."UsuarioRol"("idUsuario","idRol","asignadoEn")
 SELECT u."idUsuario",v_rol,localtimestamp FROM jsonb_array_elements(p_datos) d JOIN public."Persona" pe ON pe."tipoDocumento"='cedula' AND pe."numeroDocumento"=d->>'numeroDocumento' JOIN public."Usuario" u USING("idPersona")
 ON CONFLICT("idUsuario","idRol") DO NOTHING;
 p_resultado=jsonb_build_object('personas',v_personas,'pacientes',v_pacientes,'usuarios',v_usuarios);
 INSERT INTO public."Auditoria"("idUsuario",fecha,accion,entidad,"idRegistro","camposModificados") VALUES(p_usuario,localtimestamp,'crear','cargaPacientes',v_usuarios::text,'Carga por lote de pacientes y cuentas');
END $$;
