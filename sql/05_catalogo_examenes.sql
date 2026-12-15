-- Catálogo procedente de SQL Server: 10 categorías, 127 exámenes y 161 parámetros.
-- Ejecutar conectado a bdLaboratorio. Se puede repetir sin duplicar registros.
-- Los precios originalmente en cero se inicializan en 5.0000 para demostración.
-- No reemplaza precios, códigos ni parámetros que ya estén configurados.
-- El origen no incluye tipos de resultado, indicaciones ni rangos de referencia.
-- Los parámetros se inicializan como texto para conservar la captura flexible original.
BEGIN;
CREATE OR REPLACE PROCEDURE public.sp_importar_catalogo_examenes(p_catalogo jsonb,INOUT p_resultado jsonb)
LANGUAGE plpgsql AS $$
DECLARE
 v_item jsonb; v_ids integer[]; v_id integer; v_categoria integer; v_examen integer;
 v_categorias jsonb='{}'; v_examenes jsonb='{}'; v_posicion integer;
 v_nuevas_categorias integer=0; v_nuevos_examenes integer=0; v_nuevos_parametros integer=0;
BEGIN
 LOCK TABLE public."CategoriaExamen",public."Examen",public."ParametroExamen" IN SHARE ROW EXCLUSIVE MODE;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_catalogo->'categorias') LOOP
  SELECT array_agg("idCategoriaExamen") INTO v_ids FROM public."CategoriaExamen" WHERE lower(btrim(nombre))=lower(btrim(v_item->>'nombre'));
  IF cardinality(v_ids)>1 THEN RAISE EXCEPTION 'Hay categorías repetidas: %',v_item->>'nombre' USING ERRCODE='22023'; END IF;
  v_id=v_ids[1];
  IF v_id IS NULL THEN
   INSERT INTO public."CategoriaExamen"(nombre,activo) VALUES(v_item->>'nombre',true) RETURNING "idCategoriaExamen" INTO v_id;
   v_nuevas_categorias=v_nuevas_categorias+1;
  END IF;
  v_categorias=v_categorias||jsonb_build_object(v_item->>'idAnterior',v_id);
 END LOOP;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_catalogo->'examenes') LOOP
  v_categoria=(v_categorias->>(v_item->>'categoriaAnterior'))::integer;
  IF v_categoria IS NULL THEN RAISE EXCEPTION 'Categoría no encontrada' USING ERRCODE='22023'; END IF;
  SELECT array_agg("idExamen") INTO v_ids FROM public."Examen"
  WHERE codigo=v_item->>'codigo' OR ("idCategoriaExamen"=v_categoria AND lower(btrim(nombre))=lower(btrim(v_item->>'nombre')));
  IF cardinality(v_ids)>1 THEN RAISE EXCEPTION 'Código y nombre corresponden a exámenes diferentes: %',v_item->>'codigo' USING ERRCODE='22023'; END IF;
  v_id=v_ids[1];
  IF v_id IS NOT NULL AND EXISTS(SELECT 1 FROM public."Examen" WHERE "idExamen"=v_id AND codigo=v_item->>'codigo' AND ("idCategoriaExamen"<>v_categoria OR lower(btrim(nombre))<>lower(btrim(v_item->>'nombre')))) THEN
   RAISE EXCEPTION 'Código ya utilizado por otro examen: %',v_item->>'codigo' USING ERRCODE='22023';
  END IF;
  IF v_id IS NULL THEN
   INSERT INTO public."Examen"("idCategoriaExamen",codigo,nombre,indicaciones,"precioActual",activo)
   VALUES(v_categoria,v_item->>'codigo',v_item->>'nombre','',(v_item->>'precioActual')::decimal(14,4),true) RETURNING "idExamen" INTO v_id;
   v_nuevos_examenes=v_nuevos_examenes+1;
  END IF;
  v_examenes=v_examenes||jsonb_build_object(v_item->>'idAnterior',v_id);
 END LOOP;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_catalogo->'parametros') LOOP
  v_examen=(v_examenes->>(v_item->>'examenAnterior'))::integer;
  IF v_examen IS NULL THEN RAISE EXCEPTION 'Examen no encontrado' USING ERRCODE='22023'; END IF;
  SELECT array_agg("idParametroExamen") INTO v_ids FROM public."ParametroExamen"
  WHERE "idExamen"=v_examen AND lower(btrim(nombre))=lower(btrim(v_item->>'nombre')) AND coalesce(btrim(unidad),'')=coalesce(v_item->>'unidad','');
  IF cardinality(v_ids)>1 THEN RAISE EXCEPTION 'Hay parámetros repetidos en el examen: %',v_item->>'nombre' USING ERRCODE='22023'; END IF;
  IF v_ids[1] IS NULL THEN
   SELECT coalesce(max(posicion),0)+1 INTO v_posicion FROM public."ParametroExamen" WHERE "idExamen"=v_examen;
   INSERT INTO public."ParametroExamen"("idExamen",nombre,"tipoValor",unidad,"referenciaTexto",obligatorio,posicion,activo)
   VALUES(v_examen,v_item->>'nombre',v_item->>'tipoValor',v_item->>'unidad',NULL,true,v_posicion,true);
   v_nuevos_parametros=v_nuevos_parametros+1;
  END IF;
 END LOOP;
 p_resultado=jsonb_build_object('categoriasAgregadas',v_nuevas_categorias,'examenesAgregados',v_nuevos_examenes,'parametrosAgregados',v_nuevos_parametros);
END $$;

CALL public.sp_importar_catalogo_examenes($catalogo$
{
  "categorias": [
    {
      "idAnterior": 1,
      "nombre": "Enzimas"
    },
    {
      "idAnterior": 2,
      "nombre": "Hematología"
    },
    {
      "idAnterior": 3,
      "nombre": "Bioquímica"
    },
    {
      "idAnterior": 4,
      "nombre": "Hormonas"
    },
    {
      "idAnterior": 5,
      "nombre": "Inmunología"
    },
    {
      "idAnterior": 6,
      "nombre": "Electrolitos"
    },
    {
      "idAnterior": 7,
      "nombre": "Marcadores Tumorales"
    },
    {
      "idAnterior": 8,
      "nombre": "Orina"
    },
    {
      "idAnterior": 9,
      "nombre": "Heces"
    },
    {
      "idAnterior": 10,
      "nombre": "Diversos"
    }
  ],
  "examenes": [
    {
      "idAnterior": 1,
      "categoriaAnterior": 1,
      "codigo": "EX-0001",
      "nombre": "Amilasa - Amilasuria",
      "precioActual": "6.0000"
    },
    {
      "idAnterior": 2,
      "categoriaAnterior": 1,
      "codigo": "EX-0002",
      "nombre": "ADT / TGO",
      "precioActual": "6.0000"
    },
    {
      "idAnterior": 3,
      "categoriaAnterior": 1,
      "codigo": "EX-0003",
      "nombre": "ALT / TGP",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 4,
      "categoriaAnterior": 1,
      "codigo": "EX-0004",
      "nombre": "Gamma GT",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 5,
      "categoriaAnterior": 1,
      "codigo": "EX-0005",
      "nombre": "Fosfatasa Alcalinas",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 6,
      "categoriaAnterior": 1,
      "codigo": "EX-0006",
      "nombre": "Lipasa",
      "precioActual": "5.6000"
    },
    {
      "idAnterior": 7,
      "categoriaAnterior": 1,
      "codigo": "EX-0007",
      "nombre": "LDH",
      "precioActual": "5.7500"
    },
    {
      "idAnterior": 8,
      "categoriaAnterior": 1,
      "codigo": "EX-0008",
      "nombre": "CK total",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 9,
      "categoriaAnterior": 1,
      "codigo": "EX-0009",
      "nombre": "CKMB",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 10,
      "categoriaAnterior": 1,
      "codigo": "EX-0010",
      "nombre": "Colinesterasas",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 11,
      "categoriaAnterior": 1,
      "codigo": "EX-0011",
      "nombre": "Fosfatasa Ácida total",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 12,
      "categoriaAnterior": 1,
      "codigo": "EX-0012",
      "nombre": "Fosfatasa Ácida Prostática",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 13,
      "categoriaAnterior": 1,
      "codigo": "EX-0013",
      "nombre": "Troponina",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 14,
      "categoriaAnterior": 2,
      "codigo": "EX-0014",
      "nombre": "Biometría Hemática Completa",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 15,
      "categoriaAnterior": 2,
      "codigo": "EX-0015",
      "nombre": "Plaquetas",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 16,
      "categoriaAnterior": 2,
      "codigo": "EX-0016",
      "nombre": "Reticulositos",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 17,
      "categoriaAnterior": 2,
      "codigo": "EX-0017",
      "nombre": "Hematozoroarios Antígeno",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 18,
      "categoriaAnterior": 2,
      "codigo": "EX-0018",
      "nombre": "Eritrosedimentación",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 19,
      "categoriaAnterior": 2,
      "codigo": "EX-0019",
      "nombre": "Grupo sanguíneo / Factor Rh",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 20,
      "categoriaAnterior": 2,
      "codigo": "EX-0020",
      "nombre": "Combs directo",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 21,
      "categoriaAnterior": 2,
      "codigo": "EX-0021",
      "nombre": "Combs indirecto",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 22,
      "categoriaAnterior": 2,
      "codigo": "EX-0022",
      "nombre": "Ac antinucleares",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 23,
      "categoriaAnterior": 2,
      "codigo": "EX-0023",
      "nombre": "Tiempo de coagulación",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 24,
      "categoriaAnterior": 2,
      "codigo": "EX-0024",
      "nombre": "Tiempo de sangría",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 25,
      "categoriaAnterior": 2,
      "codigo": "EX-0025",
      "nombre": "Retracción del coágulo",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 26,
      "categoriaAnterior": 2,
      "codigo": "EX-0026",
      "nombre": "TP",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 27,
      "categoriaAnterior": 2,
      "codigo": "EX-0027",
      "nombre": "TTI",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 28,
      "categoriaAnterior": 2,
      "codigo": "EX-0028",
      "nombre": "Fibrinógeno",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 29,
      "categoriaAnterior": 3,
      "codigo": "EX-0029",
      "nombre": "Glucosa Basal",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 30,
      "categoriaAnterior": 3,
      "codigo": "EX-0030",
      "nombre": "Glucosa Postprandial",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 31,
      "categoriaAnterior": 3,
      "codigo": "EX-0031",
      "nombre": "P. tolerancia a la glucosa (P75)",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 32,
      "categoriaAnterior": 3,
      "codigo": "EX-0032",
      "nombre": "Hemoglobina Glicosilada Hb1Ac",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 33,
      "categoriaAnterior": 3,
      "codigo": "EX-0033",
      "nombre": "Fructosamina",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 34,
      "categoriaAnterior": 3,
      "codigo": "EX-0034",
      "nombre": "Peptido c",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 35,
      "categoriaAnterior": 3,
      "codigo": "EX-0035",
      "nombre": "Insulina Plasmática",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 36,
      "categoriaAnterior": 3,
      "codigo": "EX-0036",
      "nombre": "Úrea",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 37,
      "categoriaAnterior": 3,
      "codigo": "EX-0037",
      "nombre": "BUN",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 38,
      "categoriaAnterior": 3,
      "codigo": "EX-0038",
      "nombre": "Hierro sérico y transferrina",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 39,
      "categoriaAnterior": 3,
      "codigo": "EX-0039",
      "nombre": "Ferritina",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 40,
      "categoriaAnterior": 3,
      "codigo": "EX-0040",
      "nombre": "Creatinina",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 41,
      "categoriaAnterior": 3,
      "codigo": "EX-0041",
      "nombre": "Ácido Úrico",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 42,
      "categoriaAnterior": 3,
      "codigo": "EX-0042",
      "nombre": "P. totales y fracciones",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 43,
      "categoriaAnterior": 3,
      "codigo": "EX-0043",
      "nombre": "Colesterol total",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 44,
      "categoriaAnterior": 3,
      "codigo": "EX-0044",
      "nombre": "HDL / LDL colesterol",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 45,
      "categoriaAnterior": 3,
      "codigo": "EX-0045",
      "nombre": "Triglicéridos",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 46,
      "categoriaAnterior": 3,
      "codigo": "EX-0046",
      "nombre": "Lípidos totales",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 47,
      "categoriaAnterior": 3,
      "codigo": "EX-0047",
      "nombre": "Bilirrubina y fracciones",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 48,
      "categoriaAnterior": 3,
      "codigo": "EX-0048",
      "nombre": "Lipoproteina A",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 49,
      "categoriaAnterior": 3,
      "codigo": "EX-0049",
      "nombre": "Lipoproteina B",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 50,
      "categoriaAnterior": 4,
      "codigo": "EX-0050",
      "nombre": "Perfil tiroideo (T3/T4/TSH)",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 51,
      "categoriaAnterior": 4,
      "codigo": "EX-0051",
      "nombre": "TSH",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 52,
      "categoriaAnterior": 4,
      "codigo": "EX-0052",
      "nombre": "T3 - total libre",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 53,
      "categoriaAnterior": 4,
      "codigo": "EX-0053",
      "nombre": "T4 - total libre",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 54,
      "categoriaAnterior": 4,
      "codigo": "EX-0054",
      "nombre": "Anti - TPO",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 55,
      "categoriaAnterior": 4,
      "codigo": "EX-0055",
      "nombre": "Prolactina",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 56,
      "categoriaAnterior": 4,
      "codigo": "EX-0056",
      "nombre": "Progesterona",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 57,
      "categoriaAnterior": 4,
      "codigo": "EX-0057",
      "nombre": "17 - Beta estradiol",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 58,
      "categoriaAnterior": 4,
      "codigo": "EX-0058",
      "nombre": "Estradiol libre",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 59,
      "categoriaAnterior": 4,
      "codigo": "EX-0059",
      "nombre": "Testosterona",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 60,
      "categoriaAnterior": 4,
      "codigo": "EX-0060",
      "nombre": "HCG beta cuantitativo",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 61,
      "categoriaAnterior": 4,
      "codigo": "EX-0061",
      "nombre": "FSH ---LH",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 62,
      "categoriaAnterior": 4,
      "codigo": "EX-0062",
      "nombre": "Paratohormona",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 63,
      "categoriaAnterior": 4,
      "codigo": "EX-0063",
      "nombre": "Hormona de crecimiento",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 64,
      "categoriaAnterior": 5,
      "codigo": "EX-0064",
      "nombre": "Reacción de Widal",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 65,
      "categoriaAnterior": 5,
      "codigo": "EX-0065",
      "nombre": "Bruselosis",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 66,
      "categoriaAnterior": 5,
      "codigo": "EX-0066",
      "nombre": "VDRL/VRP",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 67,
      "categoriaAnterior": 5,
      "codigo": "EX-0067",
      "nombre": "Factor Reumatoideo",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 68,
      "categoriaAnterior": 5,
      "codigo": "EX-0068",
      "nombre": "Proteina C Reactiva",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 69,
      "categoriaAnterior": 5,
      "codigo": "EX-0069",
      "nombre": "ASTO I",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 70,
      "categoriaAnterior": 5,
      "codigo": "EX-0070",
      "nombre": "Herpes I / II IgM IgG",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 71,
      "categoriaAnterior": 5,
      "codigo": "EX-0071",
      "nombre": "Rubeola IgM / IgG",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 72,
      "categoriaAnterior": 5,
      "codigo": "EX-0072",
      "nombre": "Toxoplasma IgM / IgG",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 73,
      "categoriaAnterior": 5,
      "codigo": "EX-0073",
      "nombre": "Citomegalovirus IgM / IgG",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 74,
      "categoriaAnterior": 5,
      "codigo": "EX-0074",
      "nombre": "Hepatitis A",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 75,
      "categoriaAnterior": 5,
      "codigo": "EX-0075",
      "nombre": "Hepatitis B (hbsAg)",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 76,
      "categoriaAnterior": 5,
      "codigo": "EX-0076",
      "nombre": "Hepatitis C - HVC",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 77,
      "categoriaAnterior": 5,
      "codigo": "EX-0077",
      "nombre": "Helicobacter Pylori Cuantitativo",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 78,
      "categoriaAnterior": 5,
      "codigo": "EX-0078",
      "nombre": "Helicobacter Pylori Cualitativo",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 79,
      "categoriaAnterior": 5,
      "codigo": "EX-0079",
      "nombre": "Anti H pylori IgA",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 80,
      "categoriaAnterior": 5,
      "codigo": "EX-0080",
      "nombre": "HIV - 1 y 2",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 81,
      "categoriaAnterior": 5,
      "codigo": "EX-0081",
      "nombre": "Dengue IgM / IgG",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 82,
      "categoriaAnterior": 5,
      "codigo": "EX-0082",
      "nombre": "IgE Sérica",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 83,
      "categoriaAnterior": 5,
      "codigo": "EX-0083",
      "nombre": "Leptospira",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 84,
      "categoriaAnterior": 6,
      "codigo": "EX-0084",
      "nombre": "Sodio",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 85,
      "categoriaAnterior": 6,
      "codigo": "EX-0085",
      "nombre": "Potasio",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 86,
      "categoriaAnterior": 6,
      "codigo": "EX-0086",
      "nombre": "Cloro",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 87,
      "categoriaAnterior": 6,
      "codigo": "EX-0087",
      "nombre": "Calcio Total",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 88,
      "categoriaAnterior": 6,
      "codigo": "EX-0088",
      "nombre": "Calcio Tónico",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 90,
      "categoriaAnterior": 6,
      "codigo": "EX-0090",
      "nombre": "Magnesio",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 91,
      "categoriaAnterior": 6,
      "codigo": "EX-0091",
      "nombre": "Fósforo",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 92,
      "categoriaAnterior": 7,
      "codigo": "EX-0092",
      "nombre": "CEA",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 93,
      "categoriaAnterior": 7,
      "codigo": "EX-0093",
      "nombre": "Alfa Feto Proteina",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 94,
      "categoriaAnterior": 7,
      "codigo": "EX-0094",
      "nombre": "Antig. Carcinoembrionario",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 95,
      "categoriaAnterior": 7,
      "codigo": "EX-0095",
      "nombre": "Ca 125 (ovario/útero)",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 96,
      "categoriaAnterior": 7,
      "codigo": "EX-0096",
      "nombre": "Ca 15-3 (mama)",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 97,
      "categoriaAnterior": 7,
      "codigo": "EX-0097",
      "nombre": "Ca 19-9 (Páncreas)",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 98,
      "categoriaAnterior": 7,
      "codigo": "EX-0098",
      "nombre": "Ca 72-44 (Estómago)",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 99,
      "categoriaAnterior": 7,
      "codigo": "EX-0099",
      "nombre": "PSA total",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 100,
      "categoriaAnterior": 7,
      "codigo": "EX-0100",
      "nombre": "PSA libre",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 101,
      "categoriaAnterior": 7,
      "codigo": "EX-0101",
      "nombre": "Cortisol AM",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 102,
      "categoriaAnterior": 7,
      "codigo": "EX-0102",
      "nombre": "Cortisol PM",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 103,
      "categoriaAnterior": 7,
      "codigo": "EX-0103",
      "nombre": "% PSA libre",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 104,
      "categoriaAnterior": 8,
      "codigo": "EX-0104",
      "nombre": "FQS",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 105,
      "categoriaAnterior": 8,
      "codigo": "EX-0105",
      "nombre": "Gram Directo",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 106,
      "categoriaAnterior": 8,
      "codigo": "EX-0106",
      "nombre": "Cultivo y Antibiograma",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 107,
      "categoriaAnterior": 8,
      "codigo": "EX-0107",
      "nombre": "Test embarazo en orina",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 108,
      "categoriaAnterior": 8,
      "codigo": "EX-0108",
      "nombre": "Microalbuminuria",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 109,
      "categoriaAnterior": 8,
      "codigo": "EX-0109",
      "nombre": "Creatinina",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 110,
      "categoriaAnterior": 8,
      "codigo": "EX-0110",
      "nombre": "Potasio",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 111,
      "categoriaAnterior": 8,
      "codigo": "EX-0111",
      "nombre": "Drogas de abuso 7",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 112,
      "categoriaAnterior": 9,
      "codigo": "EX-0112",
      "nombre": "Coprología parasitaria",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 113,
      "categoriaAnterior": 9,
      "codigo": "EX-0113",
      "nombre": "ph Fecal",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 114,
      "categoriaAnterior": 9,
      "codigo": "EX-0114",
      "nombre": "Sangre oculta",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 115,
      "categoriaAnterior": 9,
      "codigo": "EX-0115",
      "nombre": "Coprocultivo",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 116,
      "categoriaAnterior": 9,
      "codigo": "EX-0116",
      "nombre": "Citología de moco fecal",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 117,
      "categoriaAnterior": 9,
      "codigo": "EX-0117",
      "nombre": "Cultivo micológico",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 118,
      "categoriaAnterior": 9,
      "codigo": "EX-0118",
      "nombre": "Rotavirus Ag",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 119,
      "categoriaAnterior": 9,
      "codigo": "EX-0119",
      "nombre": "Helicobacter Pylor Antígeno",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 120,
      "categoriaAnterior": 10,
      "codigo": "EX-0120",
      "nombre": "Espermatograma",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 121,
      "categoriaAnterior": 10,
      "codigo": "EX-0121",
      "nombre": "Test embarazo en sangre",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 122,
      "categoriaAnterior": 10,
      "codigo": "EX-0122",
      "nombre": "BAAR () X...dias",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 123,
      "categoriaAnterior": 10,
      "codigo": "EX-0123",
      "nombre": "Bacteriología",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 125,
      "categoriaAnterior": 10,
      "codigo": "EX-0125",
      "nombre": "Cultivo e identificación",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 126,
      "categoriaAnterior": 10,
      "codigo": "EX-0126",
      "nombre": "Cultivo Faríngeo",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 127,
      "categoriaAnterior": 10,
      "codigo": "EX-0127",
      "nombre": "Cultivo vaginal",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 128,
      "categoriaAnterior": 10,
      "codigo": "EX-0128",
      "nombre": "Cultivo Oido",
      "precioActual": "5.0000"
    },
    {
      "idAnterior": 129,
      "categoriaAnterior": 10,
      "codigo": "EX-0129",
      "nombre": "Cultivo Uretal",
      "precioActual": "5.0000"
    }
  ],
  "parametros": [
    {
      "idAnterior": 1,
      "examenAnterior": 1,
      "nombre": "Amilasa - Amilasuria",
      "unidad": "U/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 2,
      "examenAnterior": 2,
      "nombre": "ADT / TGO",
      "unidad": "U/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 3,
      "examenAnterior": 3,
      "nombre": "ALT / TGP",
      "unidad": "U/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 4,
      "examenAnterior": 4,
      "nombre": "Gamma GT",
      "unidad": "U/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 5,
      "examenAnterior": 5,
      "nombre": "Fosfatasa Alcalinas",
      "unidad": "U/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 6,
      "examenAnterior": 6,
      "nombre": "Lipasa",
      "unidad": "U/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 7,
      "examenAnterior": 7,
      "nombre": "LDH",
      "unidad": "U/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 8,
      "examenAnterior": 8,
      "nombre": "CK total",
      "unidad": "U/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 9,
      "examenAnterior": 9,
      "nombre": "CKMB",
      "unidad": "U/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 10,
      "examenAnterior": 10,
      "nombre": "Colinesterasas",
      "unidad": "U/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 11,
      "examenAnterior": 11,
      "nombre": "Fosfatasa Ácida total",
      "unidad": "U/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 12,
      "examenAnterior": 12,
      "nombre": "Fosfatasa Ácida Prostática",
      "unidad": "U/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 13,
      "examenAnterior": 13,
      "nombre": "Troponina",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 15,
      "examenAnterior": 15,
      "nombre": "Plaquetas",
      "unidad": "x10^3/µL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 16,
      "examenAnterior": 16,
      "nombre": "Reticulositos",
      "unidad": "%",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 17,
      "examenAnterior": 17,
      "nombre": "Hematozoroarios Antígeno",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 18,
      "examenAnterior": 18,
      "nombre": "Eritrosedimentación",
      "unidad": "mm/h",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 20,
      "examenAnterior": 20,
      "nombre": "Combs directo",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 21,
      "examenAnterior": 21,
      "nombre": "Combs indirecto",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 22,
      "examenAnterior": 22,
      "nombre": "Ac antinucleares",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 23,
      "examenAnterior": 23,
      "nombre": "Tiempo de coagulación",
      "unidad": "s",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 24,
      "examenAnterior": 24,
      "nombre": "Tiempo de sangría",
      "unidad": "s",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 25,
      "examenAnterior": 25,
      "nombre": "Retracción del coágulo",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 26,
      "examenAnterior": 26,
      "nombre": "TP",
      "unidad": "s",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 27,
      "examenAnterior": 27,
      "nombre": "TTI",
      "unidad": "s",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 28,
      "examenAnterior": 28,
      "nombre": "Fibrinógeno",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 29,
      "examenAnterior": 29,
      "nombre": "Glucosa Basal",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 30,
      "examenAnterior": 30,
      "nombre": "Glucosa Postprandial",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 32,
      "examenAnterior": 32,
      "nombre": "Hemoglobina Glicosilada Hb1Ac",
      "unidad": "%",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 33,
      "examenAnterior": 33,
      "nombre": "Fructosamina",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 34,
      "examenAnterior": 34,
      "nombre": "Peptido c",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 35,
      "examenAnterior": 35,
      "nombre": "Insulina Plasmática",
      "unidad": "µU/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 36,
      "examenAnterior": 36,
      "nombre": "Úrea",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 37,
      "examenAnterior": 37,
      "nombre": "BUN",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 39,
      "examenAnterior": 39,
      "nombre": "Ferritina",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 40,
      "examenAnterior": 40,
      "nombre": "Creatinina",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 41,
      "examenAnterior": 41,
      "nombre": "Ácido Úrico",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 43,
      "examenAnterior": 43,
      "nombre": "Colesterol total",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 45,
      "examenAnterior": 45,
      "nombre": "Triglicéridos",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 46,
      "examenAnterior": 46,
      "nombre": "Lípidos totales",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 48,
      "examenAnterior": 48,
      "nombre": "Lipoproteina A",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 49,
      "examenAnterior": 49,
      "nombre": "Lipoproteina B",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 51,
      "examenAnterior": 51,
      "nombre": "TSH",
      "unidad": "µUI/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 52,
      "examenAnterior": 52,
      "nombre": "T3 - total libre",
      "unidad": "ng/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 53,
      "examenAnterior": 53,
      "nombre": "T4 - total libre",
      "unidad": "ng/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 54,
      "examenAnterior": 54,
      "nombre": "Anti - TPO",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 55,
      "examenAnterior": 55,
      "nombre": "Prolactina",
      "unidad": "ng/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 56,
      "examenAnterior": 56,
      "nombre": "Progesterona",
      "unidad": "ng/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 57,
      "examenAnterior": 57,
      "nombre": "17 - Beta estradiol",
      "unidad": "pg/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 58,
      "examenAnterior": 58,
      "nombre": "Estradiol libre",
      "unidad": "pg/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 59,
      "examenAnterior": 59,
      "nombre": "Testosterona",
      "unidad": "ng/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 60,
      "examenAnterior": 60,
      "nombre": "HCG beta cuantitativo",
      "unidad": "mUI/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 62,
      "examenAnterior": 62,
      "nombre": "Paratohormona",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 63,
      "examenAnterior": 63,
      "nombre": "Hormona de crecimiento",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 64,
      "examenAnterior": 64,
      "nombre": "Reacción de Widal",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 65,
      "examenAnterior": 65,
      "nombre": "Bruselosis",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 66,
      "examenAnterior": 66,
      "nombre": "VDRL/VRP",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 67,
      "examenAnterior": 67,
      "nombre": "Factor Reumatoideo",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 68,
      "examenAnterior": 68,
      "nombre": "Proteina C Reactiva",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 69,
      "examenAnterior": 69,
      "nombre": "ASTO I",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 74,
      "examenAnterior": 74,
      "nombre": "Hepatitis A",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 75,
      "examenAnterior": 75,
      "nombre": "Hepatitis B (hbsAg)",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 76,
      "examenAnterior": 76,
      "nombre": "Hepatitis C - HVC",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 77,
      "examenAnterior": 77,
      "nombre": "Helicobacter Pylori Cuantitativo",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 78,
      "examenAnterior": 78,
      "nombre": "Helicobacter Pylori Cualitativo",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 79,
      "examenAnterior": 79,
      "nombre": "Anti H pylori IgA",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 80,
      "examenAnterior": 80,
      "nombre": "HIV - 1 y 2",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 82,
      "examenAnterior": 82,
      "nombre": "IgE Sérica",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 83,
      "examenAnterior": 83,
      "nombre": "Leptospira",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 84,
      "examenAnterior": 84,
      "nombre": "Sodio",
      "unidad": "mEq/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 85,
      "examenAnterior": 85,
      "nombre": "Potasio",
      "unidad": "mEq/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 86,
      "examenAnterior": 86,
      "nombre": "Cloro",
      "unidad": "mEq/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 87,
      "examenAnterior": 87,
      "nombre": "Calcio Total",
      "unidad": "mEq/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 88,
      "examenAnterior": 88,
      "nombre": "Calcio Tónico",
      "unidad": "mEq/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 89,
      "examenAnterior": 90,
      "nombre": "Magnesio",
      "unidad": "mEq/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 90,
      "examenAnterior": 91,
      "nombre": "Fósforo",
      "unidad": "mEq/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 91,
      "examenAnterior": 92,
      "nombre": "CEA",
      "unidad": "ng/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 92,
      "examenAnterior": 93,
      "nombre": "Alfa Feto Proteina",
      "unidad": "ng/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 93,
      "examenAnterior": 94,
      "nombre": "Antig. Carcinoembrionario",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 94,
      "examenAnterior": 95,
      "nombre": "Ca 125 (ovario/útero)",
      "unidad": "U/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 95,
      "examenAnterior": 96,
      "nombre": "Ca 15-3 (mama)",
      "unidad": "U/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 96,
      "examenAnterior": 97,
      "nombre": "Ca 19-9 (Páncreas)",
      "unidad": "U/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 97,
      "examenAnterior": 98,
      "nombre": "Ca 72-44 (Estómago)",
      "unidad": "U/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 98,
      "examenAnterior": 99,
      "nombre": "PSA total",
      "unidad": "ng/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 99,
      "examenAnterior": 100,
      "nombre": "PSA libre",
      "unidad": "ng/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 100,
      "examenAnterior": 101,
      "nombre": "Cortisol AM",
      "unidad": "ng/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 101,
      "examenAnterior": 102,
      "nombre": "Cortisol PM",
      "unidad": "ng/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 102,
      "examenAnterior": 103,
      "nombre": "% PSA libre",
      "unidad": "ng/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 103,
      "examenAnterior": 104,
      "nombre": "FQS",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 104,
      "examenAnterior": 105,
      "nombre": "Gram Directo",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 105,
      "examenAnterior": 106,
      "nombre": "Cultivo y Antibiograma",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 106,
      "examenAnterior": 107,
      "nombre": "Test embarazo en orina",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 107,
      "examenAnterior": 108,
      "nombre": "Microalbuminuria",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 108,
      "examenAnterior": 109,
      "nombre": "Creatinina",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 109,
      "examenAnterior": 110,
      "nombre": "Potasio",
      "unidad": "mEq/L",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 111,
      "examenAnterior": 112,
      "nombre": "Coprología parasitaria",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 112,
      "examenAnterior": 113,
      "nombre": "ph Fecal",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 113,
      "examenAnterior": 114,
      "nombre": "Sangre oculta",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 114,
      "examenAnterior": 115,
      "nombre": "Coprocultivo",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 115,
      "examenAnterior": 116,
      "nombre": "Citología de moco fecal",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 116,
      "examenAnterior": 117,
      "nombre": "Cultivo micológico",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 117,
      "examenAnterior": 118,
      "nombre": "Rotavirus Ag",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 118,
      "examenAnterior": 119,
      "nombre": "Helicobacter Pylor Antígeno",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 120,
      "examenAnterior": 121,
      "nombre": "Test embarazo en sangre",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 121,
      "examenAnterior": 122,
      "nombre": "BAAR () X...dias",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 122,
      "examenAnterior": 123,
      "nombre": "Bacteriología",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 123,
      "examenAnterior": 125,
      "nombre": "Cultivo e identificación",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 124,
      "examenAnterior": 126,
      "nombre": "Cultivo Faríngeo",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 125,
      "examenAnterior": 127,
      "nombre": "Cultivo vaginal",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 126,
      "examenAnterior": 128,
      "nombre": "Cultivo Oido",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 127,
      "examenAnterior": 129,
      "nombre": "Cultivo Uretal",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 128,
      "examenAnterior": 14,
      "nombre": "Glóbulos Rojos",
      "unidad": "mill/mm3",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 129,
      "examenAnterior": 14,
      "nombre": "Hemoglobina",
      "unidad": "g/dL",
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 130,
      "examenAnterior": 14,
      "nombre": "Hematocrito",
      "unidad": "%",
      "tipoValor": "texto",
      "posicion": 3
    },
    {
      "idAnterior": 131,
      "examenAnterior": 14,
      "nombre": "Glóbulos Blancos",
      "unidad": "mill/mm3",
      "tipoValor": "texto",
      "posicion": 4
    },
    {
      "idAnterior": 132,
      "examenAnterior": 14,
      "nombre": "Plaquetas",
      "unidad": "mill/mm3",
      "tipoValor": "texto",
      "posicion": 5
    },
    {
      "idAnterior": 133,
      "examenAnterior": 14,
      "nombre": "VCM",
      "unidad": "fL",
      "tipoValor": "texto",
      "posicion": 6
    },
    {
      "idAnterior": 134,
      "examenAnterior": 14,
      "nombre": "HCM",
      "unidad": "pg",
      "tipoValor": "texto",
      "posicion": 7
    },
    {
      "idAnterior": 135,
      "examenAnterior": 14,
      "nombre": "CHCM",
      "unidad": "g/dL",
      "tipoValor": "texto",
      "posicion": 8
    },
    {
      "idAnterior": 136,
      "examenAnterior": 19,
      "nombre": "Grupo sanguíneo",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 137,
      "examenAnterior": 19,
      "nombre": "Factor Rh",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 138,
      "examenAnterior": 31,
      "nombre": "Glucosa basal",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 139,
      "examenAnterior": 31,
      "nombre": "Glucosa 1 hora",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 140,
      "examenAnterior": 31,
      "nombre": "Glucosa 2 horas",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 3
    },
    {
      "idAnterior": 141,
      "examenAnterior": 38,
      "nombre": "Hierro sérico",
      "unidad": "µg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 142,
      "examenAnterior": 38,
      "nombre": "Transferrina",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 143,
      "examenAnterior": 42,
      "nombre": "Proteínas Totales",
      "unidad": "g/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 144,
      "examenAnterior": 42,
      "nombre": "Albúmina",
      "unidad": "g/dL",
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 145,
      "examenAnterior": 42,
      "nombre": "Globulinas",
      "unidad": "g/dL",
      "tipoValor": "texto",
      "posicion": 3
    },
    {
      "idAnterior": 146,
      "examenAnterior": 44,
      "nombre": "HDL",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 147,
      "examenAnterior": 44,
      "nombre": "LDL",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 148,
      "examenAnterior": 47,
      "nombre": "Bilirrubina Total",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 149,
      "examenAnterior": 47,
      "nombre": "Bilirrubina Directa",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 150,
      "examenAnterior": 47,
      "nombre": "Bilirrubina Indirecta",
      "unidad": "mg/dL",
      "tipoValor": "texto",
      "posicion": 3
    },
    {
      "idAnterior": 151,
      "examenAnterior": 50,
      "nombre": "T3",
      "unidad": "ng/dL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 152,
      "examenAnterior": 50,
      "nombre": "T4",
      "unidad": "ng/dL",
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 153,
      "examenAnterior": 50,
      "nombre": "TSH",
      "unidad": "µUI/mL",
      "tipoValor": "texto",
      "posicion": 3
    },
    {
      "idAnterior": 154,
      "examenAnterior": 61,
      "nombre": "FSH",
      "unidad": "mUI/mL",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 155,
      "examenAnterior": 61,
      "nombre": "LH",
      "unidad": "mUI/mL",
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 156,
      "examenAnterior": 70,
      "nombre": "IgM",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 157,
      "examenAnterior": 70,
      "nombre": "IgG",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 158,
      "examenAnterior": 71,
      "nombre": "IgM",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 159,
      "examenAnterior": 71,
      "nombre": "IgG",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 160,
      "examenAnterior": 72,
      "nombre": "IgM",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 161,
      "examenAnterior": 72,
      "nombre": "IgG",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 162,
      "examenAnterior": 73,
      "nombre": "IgM",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 163,
      "examenAnterior": 73,
      "nombre": "IgG",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 164,
      "examenAnterior": 81,
      "nombre": "IgM",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 165,
      "examenAnterior": 81,
      "nombre": "IgG",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 166,
      "examenAnterior": 111,
      "nombre": "Cocaína",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 167,
      "examenAnterior": 111,
      "nombre": "Marihuana",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 168,
      "examenAnterior": 111,
      "nombre": "Anfetaminas",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 3
    },
    {
      "idAnterior": 169,
      "examenAnterior": 111,
      "nombre": "Benzodiacepinas",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 4
    },
    {
      "idAnterior": 170,
      "examenAnterior": 111,
      "nombre": "Opiáceos",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 5
    },
    {
      "idAnterior": 171,
      "examenAnterior": 111,
      "nombre": "Barbitúricos",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 6
    },
    {
      "idAnterior": 172,
      "examenAnterior": 111,
      "nombre": "Metanfetaminas",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 7
    },
    {
      "idAnterior": 173,
      "examenAnterior": 120,
      "nombre": "Volumen",
      "unidad": "ml",
      "tipoValor": "texto",
      "posicion": 1
    },
    {
      "idAnterior": 174,
      "examenAnterior": 120,
      "nombre": "Concentración",
      "unidad": "mill/ml",
      "tipoValor": "texto",
      "posicion": 2
    },
    {
      "idAnterior": 175,
      "examenAnterior": 120,
      "nombre": "Movilidad",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 3
    },
    {
      "idAnterior": 176,
      "examenAnterior": 120,
      "nombre": "Morfología",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 4
    },
    {
      "idAnterior": 177,
      "examenAnterior": 120,
      "nombre": "Vitalidad",
      "unidad": null,
      "tipoValor": "texto",
      "posicion": 5
    }
  ]
}
$catalogo$::jsonb,NULL::jsonb);
COMMIT;
