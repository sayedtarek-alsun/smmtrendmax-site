import pg from 'pg';

const connectionString = process.env.DATABASE_URL || '';

if (!connectionString) {
  console.error('[db] DATABASE_URL is not set');
}

export const pool = new pg.Pool({
  connectionString,
  max: Number(process.env.PG_POOL_MAX || 4),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 15_000,
  ssl: /sslmode=(require|verify)/.test(connectionString) ? { rejectUnauthorized: false } : false,
});

pool.on('error', (err) => console.error('[db] idle client error:', err.message));

export function q(text, params) {
  return pool.query(text, params);
}

export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (err) {
    try { await client.query('rollback'); } catch (_) {}
    throw err;
  } finally {
    client.release();
  }
}
