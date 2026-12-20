"""Catálogo SQL: carga repetible, conservación de configuración y reversión atómica."""
import os
from pathlib import Path
from uuid import uuid4
from decimal import Decimal
import unittest
import psycopg
from psycopg import sql

RAIZ = Path(__file__).resolve().parents[2]


@unittest.skipUnless(os.getenv('SGLC_INTEGRACION') == '1', 'Requiere PostgreSQL de pruebas')
class PruebasCatalogoPostgreSQL(unittest.TestCase):
    def setUp(self):
        if not os.getenv('PGDATABASE', '').startswith('medilab_test'):
            self.fail('Se requiere una base medilab_test*.')
        self.base = 'medilab_test_catalogo_' + uuid4().hex[:16]
        with psycopg.connect(dbname='postgres', autocommit=True) as conexion:
            conexion.execute(sql.SQL('CREATE DATABASE {}').format(sql.Identifier(self.base)))
        self.addCleanup(self.limpiar)
        self.conexion = psycopg.connect(dbname=self.base, autocommit=True)
        self.conexion.execute((RAIZ / 'sql/01_esquema_referencia.sql').read_text(encoding='utf-8'), prepare=False)

    def limpiar(self):
        if hasattr(self, 'conexion'):
            self.conexion.close()
        if not self.base.startswith('medilab_test_catalogo_'):
            raise RuntimeError('Base de pruebas no válida.')
        with psycopg.connect(dbname='postgres', autocommit=True) as conexion:
            conexion.execute(sql.SQL('DROP DATABASE {} WITH (FORCE)').format(sql.Identifier(self.base)))

    def importar(self):
        self.conexion.execute((RAIZ / 'sql/05_catalogo_examenes.sql').read_text(encoding='utf-8'), prepare=False)

    def cantidades(self):
        return tuple(self.conexion.execute(sql.SQL('SELECT count(*) FROM public.{}').format(sql.Identifier(tabla))).fetchone()[0]
                     for tabla in ('CategoriaExamen', 'Examen', 'ParametroExamen'))

    def test_catalogo_completo_repetible_y_funciones_sin_escrituras(self):
        self.importar()
        self.assertEqual(self.cantidades(), (10, 127, 161))
        self.assertEqual(self.conexion.execute('SELECT count(*) FROM public."Examen" WHERE "precioActual"=5.0000').fetchone()[0], 123)
        self.assertEqual(self.conexion.execute('SELECT "precioActual" FROM public."Examen" WHERE codigo=%s', ['EX-0006']).fetchone()[0], Decimal('5.6000'))
        self.assertEqual(self.conexion.execute('SELECT count(*) FROM public."ParametroExamen" WHERE "referenciaTexto" IS NOT NULL').fetchone()[0], 0)
        self.conexion.execute('UPDATE public."Examen" SET "precioActual"=9.1234 WHERE codigo=%s', ['EX-0006'])
        self.importar()
        self.assertEqual(self.cantidades(), (10, 127, 161))
        self.assertEqual(self.conexion.execute('SELECT "precioActual" FROM public."Examen" WHERE codigo=%s', ['EX-0006']).fetchone()[0], Decimal('9.1234'))
        for _ in range(2):
            for archivo in ('02_procedimientos.sql', '03_gestion.sql', '04_perfiles.sql','06_imagenes.sql','07_referencias.sql','08_listados.sql'):
                self.conexion.execute((RAIZ / 'sql' / archivo).read_text(encoding='utf-8'), prepare=False)
        funciones = self.conexion.execute("SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind='f' AND p.prosrc ~* '(INSERT[[:space:]]+INTO|UPDATE[[:space:]]+public|DELETE[[:space:]]+FROM)' ").fetchall()
        self.assertEqual(funciones, [])
        for nombre in ('sp_gestion_guardar', 'sp_gestion_estado', 'sp_perfil_guardar', 'sp_guardar_paciente_propio', 'sp_recuperacion_crear', 'sp_recuperacion_cambiar'):
            self.assertEqual(self.conexion.execute("SELECT prokind FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname=%s", [nombre]).fetchone()[0], 'p')

    def test_reutiliza_nombres_existentes_y_conserva_parametros(self):
        categoria = self.conexion.execute('INSERT INTO public."CategoriaExamen"(nombre,activo) VALUES (%s,true) RETURNING "idCategoriaExamen"', ['enzimas']).fetchone()[0]
        examen = self.conexion.execute('INSERT INTO public."Examen"("idCategoriaExamen",codigo,nombre,indicaciones,"precioActual",activo) VALUES (%s,%s,%s,%s,8.2500,true) RETURNING "idExamen"', [categoria, 'AMILASA', 'Amilasa - Amilasuria', 'Preparación configurada']).fetchone()[0]
        self.conexion.execute('INSERT INTO public."ParametroExamen"("idExamen",nombre,"tipoValor",unidad,"referenciaTexto",obligatorio,posicion,activo) VALUES (%s,%s,%s,%s,%s,false,7,true)', [examen, 'Amilasa - Amilasuria', 'numerico', 'U/L', 'Referencia configurada'])
        self.importar()
        self.assertEqual(self.cantidades(), (10, 127, 161))
        self.assertEqual(self.conexion.execute('SELECT codigo,"precioActual",indicaciones FROM public."Examen" WHERE "idExamen"=%s', [examen]).fetchone(), ('AMILASA', Decimal('8.2500'), 'Preparación configurada'))
        self.assertEqual(self.conexion.execute('SELECT "tipoValor","referenciaTexto",obligatorio,posicion FROM public."ParametroExamen" WHERE "idExamen"=%s', [examen]).fetchone(), ('numerico', 'Referencia configurada', False, 7))

    def test_conflicto_de_codigo_revierte_toda_la_importacion(self):
        categoria = self.conexion.execute('INSERT INTO public."CategoriaExamen"(nombre,activo) VALUES (%s,true) RETURNING "idCategoriaExamen"', ['Categoría propia']).fetchone()[0]
        self.conexion.execute('INSERT INTO public."Examen"("idCategoriaExamen",codigo,nombre,indicaciones,"precioActual",activo) VALUES (%s,%s,%s,%s,8.2500,true)', [categoria, 'EX-0002', 'Otro examen', ''])
        with self.assertRaises(psycopg.errors.InvalidParameterValue):
            self.importar()
        self.conexion.execute('ROLLBACK')
        self.assertEqual(self.cantidades(), (1, 1, 0))
