import pg from 'pg';
export function createPool() {
  return new pg.Pool({ max: 10, connectionTimeoutMillis: 5000, statement_timeout: 10000 });
}
