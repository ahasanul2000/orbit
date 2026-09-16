import { Pool, type QueryResult, type QueryResultRow, type PoolClient } from 'pg';

try {
  process.loadEnvFile?.();
} catch (error) {
  const code = error instanceof Error && 'code' in error ? error.code : null;
  if (code !== 'ENOENT') console.error('[db] could not load runtime .env', error);
}

const defaultDatabaseUrl =
  process.platform === 'linux'
    ? 'postgres://orbitchatbot:OrbitSecurePassword2026!@127.0.0.1:5432/acimotors_orbitchatbot'
    : 'postgres://orbitchatbot:OrbitSecurePassword2026!@66.29.143.196:5432/acimotors_orbitchatbot';

const connectionString =
  process.env.DATABASE_URL ||
  defaultDatabaseUrl;

declare global {
  // eslint-disable-next-line no-var
  var __orbitPgPool: Pool | undefined;
}

export const pool: Pool =
  globalThis.__orbitPgPool ||
  new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ssl: false,
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis.__orbitPgPool = pool;
}

pool.on('error', (err) => {
  console.error('[db.server] Unexpected error on idle PostgreSQL client:', err);
});

export async function sql<T extends QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<QueryResult<T>> {
  const start = Date.now();
  try {
    const res = await pool.query<T>(text, params);
    return res;
  } catch (err: any) {
    const duration = Date.now() - start;
    console.error('[db.server] Query Error:', {
      message: err?.message,
      text,
      params,
      duration,
    });
    throw err;
  }
}

export async function transaction<T>(
  callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export { pool as db };
