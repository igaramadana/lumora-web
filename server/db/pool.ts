import mysql from 'mysql2/promise';
import { env } from '../config/env.js';

let pool: mysql.Pool | null = null;

export function getDbPool(): mysql.Pool {
  if (!pool) {
    if (!env.mysqlUrl) {
      throw new Error('MYSQL_URL tidak dikonfigurasi di .env');
    }
    pool = mysql.createPool({
      uri: env.mysqlUrl,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      timezone: 'Z',
      dateStrings: false,
    });
  }
  return pool;
}

export async function testDbConnection(): Promise<boolean> {
  const db = getDbPool();
  const [rows] = await db.query('SELECT 1 AS ok');
  return Array.isArray(rows);
}
