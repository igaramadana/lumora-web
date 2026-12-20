import mysql from 'mysql2/promise';
import { env } from '../config/env.js';

const DEFAULT_QUERY_TIMEOUT_MS = 20_000;

let pool: mysql.Pool | null = null;

function createHardenedPool(): mysql.Pool {
  if (!env.mysqlUrl) {
    throw new Error('MYSQL_URL is not configured in environment variables.');
  }

  const created = mysql.createPool({
    uri: env.mysqlUrl,
    waitForConnections: true,
    connectionLimit: 12,
    maxIdle: 4,
    // Keep below MariaDB wait_timeout (120s) so idle sockets close cleanly before the server drops them
    idleTimeout: 45_000,
    queueLimit: 0,
    connectTimeout: 12_000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10_000,
    timezone: 'Z',
    dateStrings: false,
  });

  // Ensure every string query gets a client-side timeout so a silently dropped NAT/TCP socket
  // can never hang a request or deadlock the connection pool indefinitely.
  const rawQuery = created.query.bind(created) as (
    sqlOrOptions: string | mysql.QueryOptions,
    values?: unknown
  ) => Promise<unknown>;

  (created as unknown as { query: typeof rawQuery }).query = async (
    sqlOrOptions: string | mysql.QueryOptions,
    values?: unknown
  ) => {
    const opts: mysql.QueryOptions =
      typeof sqlOrOptions === 'string'
        ? { sql: sqlOrOptions, timeout: DEFAULT_QUERY_TIMEOUT_MS }
        : { timeout: DEFAULT_QUERY_TIMEOUT_MS, ...sqlOrOptions };

    try {
      return values !== undefined ? await rawQuery(opts, values) : await rawQuery(opts);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (
        code === 'PROTOCOL_SEQUENCE_TIMEOUT' ||
        code === 'PROTOCOL_CONNECTION_LOST' ||
        code === 'ECONNRESET' ||
        code === 'ETIMEDOUT'
      ) {
        console.warn(`[lumora-db] Transient MySQL error (${code}), retrying query once...`);
        return values !== undefined ? await rawQuery(opts, values) : await rawQuery(opts);
      }
      throw err;
    }
  };

  return created;
}

export function getDbPool(): mysql.Pool {
  if (!pool) {
    pool = createHardenedPool();
  }
  return pool;
}

export async function testDbConnection(): Promise<boolean> {
  const db = getDbPool();
  const [rows] = await db.query({ sql: 'SELECT 1 AS ok', timeout: 5_000 });
  return Array.isArray(rows);
}
