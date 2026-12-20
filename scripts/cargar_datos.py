"""Carga reproducible y por lotes para probar listados con muchos pacientes."""
import argparse
from datetime import date,timedelta
import json
import os
from pathlib import Path
import random
import secrets
import time
import unicodedata
import bcrypt
import psycopg
from psycopg.types.json import Jsonb
from dotenv import load_dotenv

MASCULINOS='Ander Alejandro Andrés Antonio Ángel Benjamín Bruno Carlos César Cristian Daniel David Diego Damián Eduardo Edwin Elías Emilio Enrique Esteban Fabián Felipe Fernando Francisco Gabriel Gonzalo Guillermo Gustavo Héctor Hugo Ignacio Isaac Iván Javier Joaquín Jorge José Juan Julián Kevin Leonardo Luis Manuel Marco Mateo Matías Miguel Nicolás Óscar Pablo Patricio Pedro Rafael Raúl Ricardo Roberto Rodrigo Rubén Samuel Santiago Sebastián Sergio Simón Tomás Víctor Walter Xavier'.split()
FEMENINOS='Adriana Alejandra Alicia Amanda Ana Andrea Ángela Antonella Ariana Beatriz Bianca Camila Carla Carmen Carolina Catalina Cecilia Clara Claudia Cristina Daniela Diana Dolores Elena Elisa Elizabeth Emilia Erika Estefanía Eva Fátima Fernanda Gabriela Gloria Guadalupe Inés Irene Isabel Ivana Jimena Johanna Josefina Julia Juliana Karina Laura Leonor Leticia Liliana Lorena Lucía Luisa Luz Manuela María Mariana Maribel Mariela Martha Martina Melissa Micaela Milena Miriam Mónica Natalia Nicole Noelia Nora Olivia Paola Patricia Paula Pilar Raquel Rocío Rosa Rosario Salomé Sandra Sara Silvia Sofía Sonia Susana Teresa Valentina Valeria Vanessa Verónica Victoria Viviana Yolanda'.split()
APELLIDOS='Acosta Aguirre Alarcón Alvarado Andrade Arias Ávila Ayala Banchón Barreiro Benítez Bermúdez Bravo Burgos Cabrera Calderón Camacho Cárdenas Carrión Cedeño Cevallos Chávez Chica Chiluisa Cisneros Contreras Cornejo Correa Cortés Cruz Cuenca Delgado Díaz Domínguez Espinoza Estrada Fajardo Farfán Fernández Flores Franco García Gavilánez Gómez González Guerrero Gutiérrez Hernández Herrera Hidalgo Jaramillo Jiménez León López Lozano Macías Maldonado Marín Márquez Martínez Medina Mejía Mendoza Molina Moncayo Mora Morales Moreira Moreno Muñoz Naranjo Navarro Nieto Núñez Ochoa Olmedo Ordóñez Ortega Ortiz Osorio Palacios Palma Paredes Párraga Pazmiño Peña Peralta Pérez Pincay Ponce Quintero Ramírez Ramos Reyes Ríos Rivera Rodríguez Romero Rosales Ruiz Salazar Sánchez Santana Santos Serrano Silva Solís Suárez Tapia Terán Torres Trujillo Valencia Valverde Vargas Vásquez Vera Vergara Vinueza Zambrano Zúñiga'.split()
CIUDADES=['Quevedo','Buena Fe','Valencia','Mocache','Ventanas','Babahoyo','Guayaquil','Quito','Portoviejo','Santo Domingo','La Maná','El Empalme']
CALLES=['Av. Los Álamos','Calle Bolívar','Av. Guayaquil','Calle Sucre','Av. Quito','Calle 7 de Octubre','Calle Los Ceibos','Av. San Camilo','Calle Rocafuerte','Calle 10 de Agosto']

def cedula(indice):
 base=f'{1+indice%24:02d}{(indice//24)%6}{10000+indice//144:06d}'
 suma=sum((d-9 if d>9 else d) for i,c in enumerate(base) for d in [int(c)*(2 if i%2==0 else 1)])
 return base+str((10-suma%10)%10)

def generar(cantidad):
 rng=random.Random(20261219);hoy=date.today()
 for i in range(cantidad):
  sexo='masculino' if rng.randrange(2) else 'femenino';pool=MASCULINOS if sexo=='masculino' else FEMENINOS
  nombres=' '.join(rng.sample(pool,2));apellidos=' '.join(rng.sample(APELLIDOS,2));documento=cedula(i)
  normal=unicodedata.normalize('NFKD',nombres.split()[0]+'.'+apellidos.split()[0]).encode('ascii','ignore').decode().lower()
  usuario=f'{normal}.{documento}'
  yield {'numeroDocumento':documento,'nombres':nombres,'apellidos':apellidos,'fechaNacimiento':(hoy-timedelta(days=rng.randint(15,95*365))).isoformat(),'sexo':sexo,'direccion':f'{rng.choice(CIUDADES)}, {rng.choice(CALLES)} {rng.randint(100,2900)} y calle {rng.randint(1,32)}','telefono':f'09{rng.randrange(10000000,100000000):08d}','correo':usuario+'@example.test','nombreUsuario':usuario,'activo':rng.random()>.04}

def principal():
 argumentos=argparse.ArgumentParser(description=__doc__);argumentos.add_argument('--cantidad',type=int,default=100000);args=argumentos.parse_args()
 if not 1<=args.cantidad<=100000:raise ValueError('Usa entre 1 y 100000 pacientes.')
 raiz=Path(__file__).resolve().parents[1];load_dotenv(raiz/'.env')
 clave=os.getenv('SGLC_CLAVE_CARGA') or secrets.token_urlsafe(32)
 if len(clave.encode())>72 or len(clave)<10:raise ValueError('La clave de carga debe cumplir la política del sistema.')
 huella=bcrypt.hashpw(clave.encode(),bcrypt.gensalt(12)).decode();inicio=time.perf_counter();totales={'personas':0,'pacientes':0,'usuarios':0}
 with psycopg.connect(options='-c statement_timeout=60000') as conexion:
  nombre=conexion.execute('SELECT current_database()').fetchone()[0]
  if nombre!='bdLaboratorio' and not nombre.startswith('medilab_test'):raise RuntimeError('Base de destino no permitida.')
  administrador=conexion.execute("SELECT u.\"idUsuario\" FROM public.\"Usuario\" u JOIN public.\"Persona\" pe USING(\"idPersona\") JOIN public.\"UsuarioRol\" ur USING(\"idUsuario\") JOIN public.\"Rol\" r USING(\"idRol\") WHERE r.codigo='administrador' AND r.activo AND u.activo AND pe.activo ORDER BY u.\"idUsuario\" LIMIT 1").fetchone()
  if not administrador:raise RuntimeError('Crea primero la cuenta administradora desde la aplicación.')
  conexion.execute((raiz/'sql/09_carga_pacientes.sql').read_text(encoding='utf-8'),prepare=False);conexion.commit()
  lote=[]
  for i,persona in enumerate(generar(args.cantidad),1):
   lote.append(persona)
   if len(lote)==1000 or i==args.cantidad:
    resultado=conexion.execute('CALL public.sp_cargar_pacientes(%s,%s,%s,NULL::jsonb)',[administrador[0],Jsonb(lote),huella]).fetchone()[0];conexion.commit()
    for k,v in resultado.items():totales[k]+=v
    lote=[]
    if i%10000==0 or i==args.cantidad:print(f'{i}/{args.cantidad} pacientes procesados.',flush=True)
  for tabla in ('Persona','Paciente','Usuario','UsuarioRol'):conexion.execute(psycopg.sql.SQL('ANALYZE public.{}').format(psycopg.sql.Identifier(tabla)))
 print(json.dumps({'insertados':totales,'segundos':round(time.perf_counter()-inicio,2)},ensure_ascii=False))

if __name__=='__main__':principal()
