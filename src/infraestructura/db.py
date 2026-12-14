"""Consultas parametrizadas y transacciones con Psycopg 3."""
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool


class GrupoConexiones:
    def __init__(self):
        # libpq lee PGHOST, PGPORT, PGDATABASE, PGUSER y PGPASSWORD del entorno.
        self.grupo = ConnectionPool('', min_size=0, max_size=10, timeout=5,
            kwargs={'row_factory': dict_row, 'connect_timeout': 5,
                    'options': '-c statement_timeout=10000'}, open=True)

    def consultar(self, consulta, parametros=None):
        with self.grupo.connection() as conexion:
            cursor = conexion.execute(consulta, parametros)
            return cursor.fetchall() if cursor.description else []

    def cerrar(self):
        self.grupo.close()
