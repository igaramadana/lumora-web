import mysql from 'mysql2/promise';
import { env } from '../config/env.js';

const DEFAULT_QUERY_TIMEOUT_MS = 8_000;
const MAX_TRANSIENT_RETRIES = 2;

const RETRYABLE_CODES = new Set([
  'PROTOCOL_SEQUENCE_TIMEOUT',
  'PROTOCOL_CONNECTION_LOST',
  'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
]);

let pool: mysql.Pool | null = null;

function createHardenedPool(): mysql.Pool {
  if (!env.mysqlUrl) {
    throw new Error('MYSQL_URL is not configured in environment variables.');
  }

  const created = mysql.createPool({
    uri: env.mysqlUrl,
    compress: true,
    waitForConnections: true,
    connectionLimit: 6,
    maxIdle: 2,
    // Reap idle sockets quickly (10s) so intermediate cloud NAT/firewalls between
    // Railway and remote MariaDB cannot silently drop an idle socket before reuse.
    idleTimeout: 10_000,
    queueLimit: 0,
    connectTimeout: 8_000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 5_000,
    timezone: 'Z',
    dateStrings: false,
  });

  // Ensure every query gets a fast client-side timeout and automatic retry on
  // silently dropped TCP/NAT sockets so a single stale socket can never stall a request.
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

    let lastErr: unknown;
    for (let attempt = 0; attempt <= MAX_TRANSIENT_RETRIES; attempt++) {
      try {
        return values !== undefined ? await rawQuery(opts, values) : await rawQuery(opts);
      } catch (err) {
        lastErr = err;
        const code = (err as { code?: string })?.code;
        if (code && RETRYABLE_CODES.has(code) && attempt < MAX_TRANSIENT_RETRIES) {
          console.warn(
            `[lumora-db] Transient MySQL error (${code}), retrying (${attempt + 1}/${MAX_TRANSIENT_RETRIES})...`
          );
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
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
