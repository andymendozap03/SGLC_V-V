-- MediLab: esquema derivado del modelo logico actualizado de PowerDesigner.
-- Base destino: "bdLaboratorio". Ejecutar conectado a esa base, en un esquema public vacio.
-- Nombres entre comillas para conservar mayusculas/minusculas.
-- Todas las PK son simples y autogeneradas; UNIQUE de varias columnas evita duplicados.
-- No contiene DROP ni modifica los modelos de PowerDesigner.
BEGIN;
SET LOCAL search_path TO public;

CREATE TABLE public."Persona" (
    "idPersona" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "tipoDocumento" VARCHAR(20) NOT NULL,
    "numeroDocumento" VARCHAR(25) NOT NULL,
    "nombres" VARCHAR(150) NOT NULL,
    "apellidos" VARCHAR(150) NOT NULL,
    "fechaNacimiento" DATE NOT NULL,
    "sexo" VARCHAR(20) NOT NULL,
    "direccion" VARCHAR(250),
    "telefono" VARCHAR(25),
    "correo" VARCHAR(254),
    "creadoEn" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "activo" BOOLEAN NOT NULL,
    CONSTRAINT "pk_Persona" PRIMARY KEY ("idPersona"),
    CONSTRAINT "uq_Persona_1" UNIQUE ("tipoDocumento", "numeroDocumento")
);

CREATE TABLE public."Paciente" (
    "idPaciente" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idPersona" INTEGER NOT NULL,
    "registradoEn" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "activo" BOOLEAN NOT NULL,
    CONSTRAINT "pk_Paciente" PRIMARY KEY ("idPaciente"),
    CONSTRAINT "uq_Paciente_1" UNIQUE ("idPersona")
);

CREATE TABLE public."Medico" (
    "idMedico" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idPersona" INTEGER NOT NULL,
    "comision" DECIMAL(7,4) NOT NULL,
    "activo" BOOLEAN NOT NULL,
    CONSTRAINT "pk_Medico" PRIMARY KEY ("idMedico"),
    CONSTRAINT "uq_Medico_1" UNIQUE ("idPersona")
);

CREATE TABLE public."Especialidad" (
    "idEspecialidad" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    CONSTRAINT "pk_Especialidad" PRIMARY KEY ("idEspecialidad"),
    CONSTRAINT "uq_Especialidad_1" UNIQUE ("nombre")
);

CREATE TABLE public."Usuario" (
    "idUsuario" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idPersona" INTEGER NOT NULL,
    "nombreUsuario" VARCHAR(50) NOT NULL,
    "contrasenaHash" VARCHAR(255) NOT NULL,
    "activo" BOOLEAN NOT NULL,
    "creadoEn" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "ultimoAcceso" TIMESTAMP WITHOUT TIME ZONE,
    "fotoPerfil" BYTEA,
    CONSTRAINT "pk_Usuario" PRIMARY KEY ("idUsuario"),
    CONSTRAINT "uq_Usuario_1" UNIQUE ("idPersona"),
    CONSTRAINT "uq_Usuario_2" UNIQUE ("nombreUsuario")
);

CREATE TABLE public."Rol" (
    "idRol" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "codigo" VARCHAR(50) NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "descripcion" TEXT,
    "activo" BOOLEAN NOT NULL,
    CONSTRAINT "pk_Rol" PRIMARY KEY ("idRol"),
    CONSTRAINT "uq_Rol_1" UNIQUE ("codigo"),
    CONSTRAINT "uq_Rol_2" UNIQUE ("nombre")
);

CREATE TABLE public."Modulo" (
    "idModulo" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "codigo" VARCHAR(50) NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "activo" BOOLEAN NOT NULL,
    CONSTRAINT "pk_Modulo" PRIMARY KEY ("idModulo"),
    CONSTRAINT "uq_Modulo_1" UNIQUE ("codigo")
);

CREATE TABLE public."Accion" (
    "idAccion" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "codigo" VARCHAR(50) NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    CONSTRAINT "pk_Accion" PRIMARY KEY ("idAccion"),
    CONSTRAINT "uq_Accion_1" UNIQUE ("codigo")
);

CREATE TABLE public."Permiso" (
    "idPermiso" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idModulo" INTEGER NOT NULL,
    "idAccion" INTEGER NOT NULL,
    "alcance" VARCHAR(10) NOT NULL,
    "activo" BOOLEAN NOT NULL,
    CONSTRAINT "pk_Permiso" PRIMARY KEY ("idPermiso"),
    CONSTRAINT "uq_Permiso_1" UNIQUE ("idModulo", "idAccion", "alcance")
);

CREATE TABLE public."RecuperacionContrasena" (
    "idRecuperacionContrasena" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idUsuario" INTEGER NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "creadoEn" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "expiraEn" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "usadoEn" TIMESTAMP WITHOUT TIME ZONE,
    CONSTRAINT "pk_RecuperacionContrasena" PRIMARY KEY ("idRecuperacionContrasena"),
    CONSTRAINT "uq_RecuperacionContrasena_1" UNIQUE ("tokenHash")
);

CREATE TABLE public."Laboratorio" (
    "idLaboratorio" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "ruc" VARCHAR(13) NOT NULL,
    "direccion" VARCHAR(250) NOT NULL,
    "telefono" VARCHAR(25),
    "correo" VARCHAR(254),
    "zonaHoraria" VARCHAR(80) NOT NULL,
    "logo" BYTEA,
    CONSTRAINT "pk_Laboratorio" PRIMARY KEY ("idLaboratorio"),
    CONSTRAINT "uq_Laboratorio_1" UNIQUE ("ruc")
);

CREATE TABLE public."CategoriaExamen" (
    "idCategoriaExamen" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "activo" BOOLEAN NOT NULL,
    CONSTRAINT "pk_CategoriaExamen" PRIMARY KEY ("idCategoriaExamen"),
    CONSTRAINT "uq_CategoriaExamen_1" UNIQUE ("nombre")
);

CREATE TABLE public."Examen" (
    "idExamen" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idCategoriaExamen" INTEGER NOT NULL,
    "codigo" VARCHAR(50) NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "indicaciones" TEXT NOT NULL,
    "precioActual" DECIMAL(14,4) NOT NULL,
    "activo" BOOLEAN NOT NULL,
    CONSTRAINT "pk_Examen" PRIMARY KEY ("idExamen"),
    CONSTRAINT "uq_Examen_1" UNIQUE ("codigo")
);

CREATE TABLE public."ParametroExamen" (
    "idParametroExamen" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idExamen" INTEGER NOT NULL,
    "nombre" VARCHAR(150) NOT NULL,
    "tipoValor" VARCHAR(10) NOT NULL,
    "unidad" VARCHAR(40),
    "referenciaTexto" VARCHAR(300),
    "obligatorio" BOOLEAN NOT NULL,
    "posicion" INTEGER NOT NULL,
    "activo" BOOLEAN NOT NULL,
    CONSTRAINT "pk_ParametroExamen" PRIMARY KEY ("idParametroExamen")
);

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

CREATE TABLE public."AgendaCupo" (
    "idAgendaCupo" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idLaboratorio" INTEGER NOT NULL,
    "inicio" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "fin" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "capacidad" INTEGER NOT NULL,
    "habilitado" BOOLEAN NOT NULL,
    CONSTRAINT "pk_AgendaCupo" PRIMARY KEY ("idAgendaCupo")
);

CREATE TABLE public."SolicitudExamen" (
    "idSolicitudExamen" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idPaciente" INTEGER NOT NULL,
    "idMedico" INTEGER,
    "idAgendaCupo" INTEGER NOT NULL,
    "idUsuarioRegistro" INTEGER NOT NULL,
    "codigo" VARCHAR(50) NOT NULL,
    "solicitadoEn" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "estado" VARCHAR(20) NOT NULL,
    "observaciones" TEXT,
    CONSTRAINT "pk_SolicitudExamen" PRIMARY KEY ("idSolicitudExamen"),
    CONSTRAINT "uq_SolicitudExamen_1" UNIQUE ("codigo")
);

CREATE TABLE public."DetalleSolicitud" (
    "idDetalleSolicitud" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idSolicitudExamen" INTEGER NOT NULL,
    "idExamen" INTEGER NOT NULL,
    "nombreExamen" VARCHAR(150) NOT NULL,
    "precioPactado" DECIMAL(14,4) NOT NULL,
    CONSTRAINT "pk_DetalleSolicitud" PRIMARY KEY ("idDetalleSolicitud")
);

CREATE TABLE public."Orden" (
    "idOrden" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idSolicitudExamen" INTEGER NOT NULL,
    "idUsuarioEmision" INTEGER NOT NULL,
    "numero" VARCHAR(40) NOT NULL,
    "emitidaEn" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "pacienteSnapshot" TEXT NOT NULL,
    CONSTRAINT "pk_Orden" PRIMARY KEY ("idOrden"),
    CONSTRAINT "uq_Orden_1" UNIQUE ("numero"),
    CONSTRAINT "uq_Orden_2" UNIQUE ("idSolicitudExamen")
);

CREATE TABLE public."HistorialEstado" (
    "idHistorialEstado" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idSolicitudExamen" INTEGER NOT NULL,
    "idUsuario" INTEGER NOT NULL,
    "estadoAnterior" VARCHAR(20),
    "estadoNuevo" VARCHAR(20) NOT NULL,
    "fecha" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "motivo" TEXT,
    CONSTRAINT "pk_HistorialEstado" PRIMARY KEY ("idHistorialEstado")
);

CREATE TABLE public."ResultadoExamen" (
    "idResultadoExamen" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idUsuarioRegistro" INTEGER,
    "idDetalleSolicitud" INTEGER NOT NULL,
    "idParametroExamen" INTEGER NOT NULL,
    "nombreParametro" VARCHAR(150) NOT NULL,
    "tipoValor" VARCHAR(10) NOT NULL,
    "unidad" VARCHAR(40),
    "referenciaTexto" VARCHAR(300),
    "obligatorio" BOOLEAN NOT NULL,
    "idReferenciaParametro" INTEGER CONSTRAINT "fk_ResultadoExamen_ReferenciaParametro" REFERENCES public."ReferenciaParametro"("idReferenciaParametro"),
    "referenciaAplicada" JSONB,
    "valorNumerico" DECIMAL(16,4),
    "valorTexto" TEXT,
    "registradoEn" TIMESTAMP WITHOUT TIME ZONE,
    CONSTRAINT "pk_ResultadoExamen" PRIMARY KEY ("idResultadoExamen"),
    CONSTRAINT "uq_ResultadoExamen_1" UNIQUE ("idDetalleSolicitud", "idParametroExamen")
);

CREATE TABLE public."InformeResultado" (
    "idInformeResultado" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idOrden" INTEGER NOT NULL,
    "idUsuarioRevision" INTEGER,
    "idUsuarioPublicacion" INTEGER,
    "version" INTEGER NOT NULL,
    "estado" VARCHAR(20) NOT NULL,
    "contenido" TEXT NOT NULL,
    "archivoClave" VARCHAR(500),
    "archivoSha256" VARCHAR(64),
    "revisadoEn" TIMESTAMP WITHOUT TIME ZONE,
    "publicadoEn" TIMESTAMP WITHOUT TIME ZONE,
    "motivoRetiro" TEXT,
    CONSTRAINT "pk_InformeResultado" PRIMARY KEY ("idInformeResultado"),
    CONSTRAINT "uq_InformeResultado_1" UNIQUE ("idOrden", "version")
);

CREATE TABLE public."AccesoResultadoQr" (
    "idAccesoResultadoQr" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idOrden" INTEGER NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "creadoEn" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "expiraEn" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "revocadoEn" TIMESTAMP WITHOUT TIME ZONE,
    CONSTRAINT "pk_AccesoResultadoQr" PRIMARY KEY ("idAccesoResultadoQr"),
    CONSTRAINT "uq_AccesoResultadoQr_1" UNIQUE ("tokenHash")
);

CREATE TABLE public."Comprobante" (
    "idComprobante" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idOrden" INTEGER NOT NULL,
    "idUsuarioEmision" INTEGER NOT NULL,
    "idUsuarioAnulacion" INTEGER,
    "numero" VARCHAR(40) NOT NULL,
    "emitidoEn" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "anuladoEn" TIMESTAMP WITHOUT TIME ZONE,
    "motivoAnulacion" TEXT,
    CONSTRAINT "pk_Comprobante" PRIMARY KEY ("idComprobante"),
    CONSTRAINT "uq_Comprobante_1" UNIQUE ("numero"),
    CONSTRAINT "uq_Comprobante_2" UNIQUE ("idOrden")
);

CREATE TABLE public."Pago" (
    "idPago" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idOrden" INTEGER NOT NULL,
    "idUsuarioRegistro" INTEGER NOT NULL,
    "idUsuarioAnulacion" INTEGER,
    "monto" DECIMAL(14,4) NOT NULL,
    "metodo" VARCHAR(20) NOT NULL,
    "referencia" VARCHAR(100),
    "pagadoEn" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "anuladoEn" TIMESTAMP WITHOUT TIME ZONE,
    "motivoAnulacion" TEXT,
    CONSTRAINT "pk_Pago" PRIMARY KEY ("idPago")
);

CREATE TABLE public."Auditoria" (
    "idAuditoria" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idUsuario" INTEGER,
    "fecha" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    "accion" VARCHAR(10) NOT NULL,
    "entidad" VARCHAR(80) NOT NULL,
    "idRegistro" VARCHAR(100) NOT NULL,
    "camposModificados" TEXT NOT NULL,
    "direccionIp" VARCHAR(45),
    CONSTRAINT "pk_Auditoria" PRIMARY KEY ("idAuditoria")
);

CREATE TABLE public."UsuarioRol" (
    "idUsuarioRol" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idRol" INTEGER NOT NULL,
    "idUsuario" INTEGER NOT NULL,
    "asignadoEn" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    CONSTRAINT "pk_UsuarioRol" PRIMARY KEY ("idUsuarioRol"),
    CONSTRAINT "uq_UsuarioRol_1" UNIQUE ("idUsuario", "idRol")
);

CREATE TABLE public."RolPermiso" (
    "idRolPermiso" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idPermiso" INTEGER NOT NULL,
    "idRol" INTEGER NOT NULL,
    "asignadoEn" TIMESTAMP WITHOUT TIME ZONE NOT NULL,
    CONSTRAINT "pk_RolPermiso" PRIMARY KEY ("idRolPermiso"),
    CONSTRAINT "uq_RolPermiso_1" UNIQUE ("idRol", "idPermiso")
);

CREATE TABLE public."MedicoEspecialidad" (
    "idMedicoEspecialidad" INTEGER GENERATED ALWAYS AS IDENTITY NOT NULL,
    "idEspecialidad" INTEGER NOT NULL,
    "idMedico" INTEGER NOT NULL,
    "principal" BOOLEAN NOT NULL,
    CONSTRAINT "pk_MedicoEspecialidad" PRIMARY KEY ("idMedicoEspecialidad"),
    CONSTRAINT "uq_MedicoEspecialidad_1" UNIQUE ("idMedico", "idEspecialidad")
);

-- Relaciones: se agregan despues de crear todas las tablas.
ALTER TABLE public."Paciente" ADD CONSTRAINT "fk_Paciente_idPersona"
    FOREIGN KEY ("idPersona") REFERENCES public."Persona" ("idPersona")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."Medico" ADD CONSTRAINT "fk_Medico_idPersona"
    FOREIGN KEY ("idPersona") REFERENCES public."Persona" ("idPersona")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."Usuario" ADD CONSTRAINT "fk_Usuario_idPersona"
    FOREIGN KEY ("idPersona") REFERENCES public."Persona" ("idPersona")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."Permiso" ADD CONSTRAINT "fk_Permiso_idModulo"
    FOREIGN KEY ("idModulo") REFERENCES public."Modulo" ("idModulo")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."Permiso" ADD CONSTRAINT "fk_Permiso_idAccion"
    FOREIGN KEY ("idAccion") REFERENCES public."Accion" ("idAccion")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."RecuperacionContrasena" ADD CONSTRAINT "fk_RecuperacionContrasena_idUsuario"
    FOREIGN KEY ("idUsuario") REFERENCES public."Usuario" ("idUsuario")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."Examen" ADD CONSTRAINT "fk_Examen_idCategoriaExamen"
    FOREIGN KEY ("idCategoriaExamen") REFERENCES public."CategoriaExamen" ("idCategoriaExamen")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."ParametroExamen" ADD CONSTRAINT "fk_ParametroExamen_idExamen"
    FOREIGN KEY ("idExamen") REFERENCES public."Examen" ("idExamen")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."AgendaCupo" ADD CONSTRAINT "fk_AgendaCupo_idLaboratorio"
    FOREIGN KEY ("idLaboratorio") REFERENCES public."Laboratorio" ("idLaboratorio")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."SolicitudExamen" ADD CONSTRAINT "fk_SolicitudExamen_idPaciente"
    FOREIGN KEY ("idPaciente") REFERENCES public."Paciente" ("idPaciente")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."SolicitudExamen" ADD CONSTRAINT "fk_SolicitudExamen_idMedico"
    FOREIGN KEY ("idMedico") REFERENCES public."Medico" ("idMedico")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."SolicitudExamen" ADD CONSTRAINT "fk_SolicitudExamen_idAgendaCupo"
    FOREIGN KEY ("idAgendaCupo") REFERENCES public."AgendaCupo" ("idAgendaCupo")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."SolicitudExamen" ADD CONSTRAINT "fk_SolicitudExamen_idUsuarioRegistro"
    FOREIGN KEY ("idUsuarioRegistro") REFERENCES public."Usuario" ("idUsuario")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."DetalleSolicitud" ADD CONSTRAINT "fk_DetalleSolicitud_idSolicitudExamen"
    FOREIGN KEY ("idSolicitudExamen") REFERENCES public."SolicitudExamen" ("idSolicitudExamen")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."DetalleSolicitud" ADD CONSTRAINT "fk_DetalleSolicitud_idExamen"
    FOREIGN KEY ("idExamen") REFERENCES public."Examen" ("idExamen")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."Orden" ADD CONSTRAINT "fk_Orden_idSolicitudExamen"
    FOREIGN KEY ("idSolicitudExamen") REFERENCES public."SolicitudExamen" ("idSolicitudExamen")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."Orden" ADD CONSTRAINT "fk_Orden_idUsuarioEmision"
    FOREIGN KEY ("idUsuarioEmision") REFERENCES public."Usuario" ("idUsuario")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."HistorialEstado" ADD CONSTRAINT "fk_HistorialEstado_idSolicitudExamen"
    FOREIGN KEY ("idSolicitudExamen") REFERENCES public."SolicitudExamen" ("idSolicitudExamen")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."HistorialEstado" ADD CONSTRAINT "fk_HistorialEstado_idUsuario"
    FOREIGN KEY ("idUsuario") REFERENCES public."Usuario" ("idUsuario")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."ResultadoExamen" ADD CONSTRAINT "fk_ResultadoExamen_idUsuarioRegistro"
    FOREIGN KEY ("idUsuarioRegistro") REFERENCES public."Usuario" ("idUsuario")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."InformeResultado" ADD CONSTRAINT "fk_InformeResultado_idOrden"
    FOREIGN KEY ("idOrden") REFERENCES public."Orden" ("idOrden")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."InformeResultado" ADD CONSTRAINT "fk_InformeResultado_idUsuarioRevision"
    FOREIGN KEY ("idUsuarioRevision") REFERENCES public."Usuario" ("idUsuario")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."InformeResultado" ADD CONSTRAINT "fk_InformeResultado_idUsuarioPublicacion"
    FOREIGN KEY ("idUsuarioPublicacion") REFERENCES public."Usuario" ("idUsuario")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."AccesoResultadoQr" ADD CONSTRAINT "fk_AccesoResultadoQr_idOrden"
    FOREIGN KEY ("idOrden") REFERENCES public."Orden" ("idOrden")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."Comprobante" ADD CONSTRAINT "fk_Comprobante_idOrden"
    FOREIGN KEY ("idOrden") REFERENCES public."Orden" ("idOrden")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."Comprobante" ADD CONSTRAINT "fk_Comprobante_idUsuarioEmision"
    FOREIGN KEY ("idUsuarioEmision") REFERENCES public."Usuario" ("idUsuario")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."Comprobante" ADD CONSTRAINT "fk_Comprobante_idUsuarioAnulacion"
    FOREIGN KEY ("idUsuarioAnulacion") REFERENCES public."Usuario" ("idUsuario")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."Pago" ADD CONSTRAINT "fk_Pago_idOrden"
    FOREIGN KEY ("idOrden") REFERENCES public."Orden" ("idOrden")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."Pago" ADD CONSTRAINT "fk_Pago_idUsuarioRegistro"
    FOREIGN KEY ("idUsuarioRegistro") REFERENCES public."Usuario" ("idUsuario")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."Pago" ADD CONSTRAINT "fk_Pago_idUsuarioAnulacion"
    FOREIGN KEY ("idUsuarioAnulacion") REFERENCES public."Usuario" ("idUsuario")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."Auditoria" ADD CONSTRAINT "fk_Auditoria_idUsuario"
    FOREIGN KEY ("idUsuario") REFERENCES public."Usuario" ("idUsuario")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."UsuarioRol" ADD CONSTRAINT "fk_UsuarioRol_idUsuario"
    FOREIGN KEY ("idUsuario") REFERENCES public."Usuario" ("idUsuario")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."UsuarioRol" ADD CONSTRAINT "fk_UsuarioRol_idRol"
    FOREIGN KEY ("idRol") REFERENCES public."Rol" ("idRol")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."RolPermiso" ADD CONSTRAINT "fk_RolPermiso_idRol"
    FOREIGN KEY ("idRol") REFERENCES public."Rol" ("idRol")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."RolPermiso" ADD CONSTRAINT "fk_RolPermiso_idPermiso"
    FOREIGN KEY ("idPermiso") REFERENCES public."Permiso" ("idPermiso")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."MedicoEspecialidad" ADD CONSTRAINT "fk_MedicoEspecialidad_idMedico"
    FOREIGN KEY ("idMedico") REFERENCES public."Medico" ("idMedico")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."MedicoEspecialidad" ADD CONSTRAINT "fk_MedicoEspecialidad_idEspecialidad"
    FOREIGN KEY ("idEspecialidad") REFERENCES public."Especialidad" ("idEspecialidad")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."ResultadoExamen" ADD CONSTRAINT "fk_ResultadoExamen_idDetalleSolicitud"
    FOREIGN KEY ("idDetalleSolicitud") REFERENCES public."DetalleSolicitud" ("idDetalleSolicitud")
    ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE public."ResultadoExamen" ADD CONSTRAINT "fk_ResultadoExamen_idParametroExamen"
    FOREIGN KEY ("idParametroExamen") REFERENCES public."ParametroExamen" ("idParametroExamen")
    ON UPDATE NO ACTION ON DELETE NO ACTION;

-- Indices de claves foraneas que no estan cubiertos por una PK o UNIQUE.
CREATE INDEX "ix_Permiso_idAccion" ON public."Permiso" ("idAccion");
CREATE INDEX "ix_RecuperacionContrasena_idUsuario" ON public."RecuperacionContrasena" ("idUsuario");
CREATE INDEX "ix_Examen_idCategoriaExamen" ON public."Examen" ("idCategoriaExamen");
CREATE INDEX "ix_ParametroExamen_idExamen" ON public."ParametroExamen" ("idExamen");
CREATE INDEX "ix_AgendaCupo_idLaboratorio" ON public."AgendaCupo" ("idLaboratorio");
CREATE INDEX "ix_SolicitudExamen_idPaciente" ON public."SolicitudExamen" ("idPaciente");
CREATE INDEX "ix_SolicitudExamen_idMedico" ON public."SolicitudExamen" ("idMedico");
CREATE INDEX "ix_SolicitudExamen_idAgendaCupo" ON public."SolicitudExamen" ("idAgendaCupo");
CREATE INDEX "ix_SolicitudExamen_idUsuarioRegistro" ON public."SolicitudExamen" ("idUsuarioRegistro");
CREATE INDEX "ix_DetalleSolicitud_idSolicitudExamen" ON public."DetalleSolicitud" ("idSolicitudExamen");
CREATE INDEX "ix_DetalleSolicitud_idExamen" ON public."DetalleSolicitud" ("idExamen");
CREATE INDEX "ix_Orden_idUsuarioEmision" ON public."Orden" ("idUsuarioEmision");
CREATE INDEX "ix_HistorialEstado_idSolicitudExamen" ON public."HistorialEstado" ("idSolicitudExamen");
CREATE INDEX "ix_HistorialEstado_idUsuario" ON public."HistorialEstado" ("idUsuario");
CREATE INDEX "ix_ResultadoExamen_idUsuarioRegistro" ON public."ResultadoExamen" ("idUsuarioRegistro");
CREATE INDEX "ix_InformeResultado_idUsuarioRevision" ON public."InformeResultado" ("idUsuarioRevision");
CREATE INDEX "ix_InformeResultado_idUsuarioPublicacion" ON public."InformeResultado" ("idUsuarioPublicacion");
CREATE INDEX "ix_AccesoResultadoQr_idOrden" ON public."AccesoResultadoQr" ("idOrden");
CREATE INDEX "ix_Comprobante_idUsuarioEmision" ON public."Comprobante" ("idUsuarioEmision");
CREATE INDEX "ix_Comprobante_idUsuarioAnulacion" ON public."Comprobante" ("idUsuarioAnulacion");
CREATE INDEX "ix_Pago_idOrden" ON public."Pago" ("idOrden");
CREATE INDEX "ix_Pago_idUsuarioRegistro" ON public."Pago" ("idUsuarioRegistro");
CREATE INDEX "ix_Pago_idUsuarioAnulacion" ON public."Pago" ("idUsuarioAnulacion");
CREATE INDEX "ix_Auditoria_idUsuario" ON public."Auditoria" ("idUsuario");
CREATE INDEX "ix_UsuarioRol_idRol" ON public."UsuarioRol" ("idRol");
CREATE INDEX "ix_RolPermiso_idPermiso" ON public."RolPermiso" ("idPermiso");
CREATE INDEX "ix_MedicoEspecialidad_idEspecialidad" ON public."MedicoEspecialidad" ("idEspecialidad");
CREATE INDEX "ix_ResultadoExamen_idParametroExamen" ON public."ResultadoExamen" ("idParametroExamen");

COMMENT ON COLUMN public."DetalleSolicitud"."precioPactado" IS 'Precio acordado al solicitar el examen. La aplicacion lo copia desde Examen.precioActual al registrar el detalle; no se recalcula al cambiar el catalogo.';
COMMENT ON COLUMN public."Orden"."pacienteSnapshot" IS 'Copia de los datos del paciente al emitir la orden, conservada como texto.';
COMMENT ON TABLE public."RolPermiso" IS 'Permisos configurables de los roles de la aplicacion; no son roles LOGIN de PostgreSQL.';

COMMIT;
