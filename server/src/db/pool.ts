import mysql, { type Pool, type PoolConnection, type RowDataPacket, type ResultSetHeader } from 'mysql2/promise';
import { env } from '../config/env.js';

export type DbClient = Pool | PoolConnection;
export type QueryRows<T = Record<string, unknown>> = (T & RowDataPacket)[];

let poolInstance: Pool | null = null;

function buildSslOption() {
  return env.db.ssl ? { rejectUnauthorized: env.db.sslRejectUnauthorized } : undefined;
}

export function getPool(): Pool {
  if (!poolInstance) {
    const ssl = buildSslOption();
    poolInstance = mysql.createPool({
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      database: env.db.database,
      waitForConnections: true,
      connectionLimit: env.db.connectionLimit,
      queueLimit: 0,
      dateStrings: ['DATE'],
      timezone: '+05:30',
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
      connectTimeout: 20000,
      allowPublicKeyRetrieval: env.db.allowPublicKeyRetrieval,
      ...(ssl ? { ssl } : {}),
    } as mysql.PoolOptions);
  }
  return poolInstance;
}

/**
 * Creates a one-off connection with `multipleStatements: true` strictly for SQL migrations,
 * keeping multi-statement execution disabled on the application query pool.
 */
export async function createMigrationConnection() {
  const ssl = buildSslOption();
  return mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
    multipleStatements: true,
    timezone: '+05:30',
    connectTimeout: 20000,
    allowPublicKeyRetrieval: env.db.allowPublicKeyRetrieval,
    ...(ssl ? { ssl } : {}),
  } as mysql.ConnectionOptions);
}

export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
  conn?: DbClient
): Promise<T[]> {
  const client = conn ?? getPool();
  const [rows] = await client.query<QueryRows<T>>(sql, params);
  return rows;
}

export async function queryOne<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
  conn?: DbClient
): Promise<T | null> {
  const rows = await query<T>(sql, params, conn);
  return rows.length > 0 ? rows[0] : null;
}

export async function execute(
  sql: string,
  params: unknown[] = [],
  conn?: DbClient
): Promise<ResultSetHeader> {
  const client = conn ?? getPool();
  const [result] = await client.query<ResultSetHeader>(sql, params);
  return result;
}

export async function withTransaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function closePool(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}
