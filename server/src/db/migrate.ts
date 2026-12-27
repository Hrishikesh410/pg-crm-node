import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from '../config/env.js';
import { createMigrationConnection } from './pool.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultMigrationsDir = fs.existsSync(path.join(__dirname, 'migrations'))
  ? path.join(__dirname, 'migrations')
  : path.resolve(__dirname, '../../src/db/migrations');

const DEFAULT_LOCK_TIMEOUT_SECONDS = 30;
const MYSQL_MAX_LOCK_NAME_LENGTH = 64;

export interface MigrationConnectionLike {
  query(sql: string, params?: unknown[]): Promise<[unknown, unknown]>;
  end(): Promise<void>;
}

export interface RunMigrationsOptions {
  createConnection?: () => Promise<MigrationConnectionLike>;
  lockName?: string;
  lockTimeoutSeconds?: number;
  migrationsDir?: string;
  readMigrationFile?: (filePath: string) => string;
}

interface ColumnSpec {
  table: string;
  column: string;
}

interface MigrationDefinition {
  version: string;
  file: string;
  requiredTables?: string[];
  requiredColumns?: ColumnSpec[];
  requiredNullableColumns?: ColumnSpec[];
  allowPartialRerun?: boolean;
}

export const MIGRATIONS: readonly MigrationDefinition[] = [
  {
    version: 'V1',
    file: 'V1__init_schema.sql',
    requiredTables: [
      'owners',
      'properties',
      'floors',
      'rooms',
      'beds',
      'residents',
      'stays',
      'invoices',
      'invoice_line_items',
      'payments',
      'payment_allocations',
      'deposit_transactions',
      'electricity_bills',
      'electricity_shares',
      'expenses',
      'maintenance_tickets',
      'maintenance_status_history',
    ],
  },
  {
    version: 'V2',
    file: 'V2__bookings_notice_and_reserved_beds.sql',
    requiredTables: ['bookings', 'booking_status_history', 'token_transactions'],
    requiredColumns: [{ table: 'stays', column: 'expected_move_out_date' }],
  },
  {
    version: 'V3',
    file: 'V3__resident_documents_and_simple_ops.sql',
    requiredTables: ['resident_documents'],
    requiredColumns: [
      { table: 'resident_documents', column: 'resident_id' },
      { table: 'resident_documents', column: 'doc_type' },
      { table: 'resident_documents', column: 'storage_path' },
    ],
  },
  {
    version: 'V4',
    file: 'V4__make_booking_bed_and_movein_optional.sql',
    requiredNullableColumns: [
      { table: 'bookings', column: 'bed_id' },
      { table: 'bookings', column: 'expected_move_in_date' },
      { table: 'bookings', column: 'hold_until_date' },
      { table: 'bookings', column: 'monthly_rent' },
    ],
    allowPartialRerun: true,
  },
  {
    version: 'V5',
    file: 'V5__tenant_branding_and_roles.sql',
    requiredTables: ['tenant_branding'],
    requiredColumns: [
      { table: 'owners', column: 'tenant_id' },
      { table: 'owners', column: 'role' },
      { table: 'tenant_branding', column: 'tenant_id' },
      { table: 'tenant_branding', column: 'brand_name' },
      { table: 'tenant_branding', column: 'onboarding_completed' },
    ],
  },
];

export function buildMigrationLockName(databaseName = env.db.database): string {
  const sanitized = (databaseName || 'pg_crm').replace(/[^a-zA-Z0-9_-]/g, '_');
  const raw = `pg_crm_migrations:${sanitized}`;
  return raw.length <= MYSQL_MAX_LOCK_NAME_LENGTH
    ? raw
    : raw.slice(0, MYSQL_MAX_LOCK_NAME_LENGTH);
}

async function queryRows<T>(
  conn: MigrationConnectionLike,
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const [rows] = await conn.query(sql, params);
  return Array.isArray(rows) ? (rows as T[]) : [];
}

async function queryFirst<T>(
  conn: MigrationConnectionLike,
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await queryRows<T>(conn, sql, params);
  return rows.length > 0 ? rows[0] : null;
}

async function tableExists(conn: MigrationConnectionLike, tableName: string): Promise<boolean> {
  const row = await queryFirst<{ cnt: number }>(
    conn,
    `SELECT COUNT(*) AS cnt
     FROM information_schema.tables
     WHERE table_schema = DATABASE() AND table_name = ?`,
    [tableName]
  );
  return Number(row?.cnt ?? 0) > 0;
}

async function columnExists(
  conn: MigrationConnectionLike,
  tableName: string,
  colName: string
): Promise<boolean> {
  const row = await queryFirst<{ cnt: number }>(
    conn,
    `SELECT COUNT(*) AS cnt
     FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    [tableName, colName]
  );
  return Number(row?.cnt ?? 0) > 0;
}

async function columnIsNullable(
  conn: MigrationConnectionLike,
  tableName: string,
  colName: string
): Promise<boolean> {
  const row = await queryFirst<{ is_nullable: string }>(
    conn,
    `SELECT IS_NULLABLE AS is_nullable
     FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    [tableName, colName]
  );
  return row?.is_nullable === 'YES';
}

type SchemaState =
  | { status: 'complete' }
  | { status: 'absent' }
  | { status: 'partial'; missing: string[] };

async function inspectMigrationSchema(
  conn: MigrationConnectionLike,
  migration: MigrationDefinition
): Promise<SchemaState> {
  let presentCount = 0;
  const missing: string[] = [];

  for (const table of migration.requiredTables ?? []) {
    if (await tableExists(conn, table)) {
      presentCount++;
    } else {
      missing.push(`table ${table}`);
    }
  }

  for (const { table, column } of migration.requiredColumns ?? []) {
    if (await columnExists(conn, table, column)) {
      presentCount++;
    } else {
      missing.push(`column ${table}.${column}`);
    }
  }

  for (const { table, column } of migration.requiredNullableColumns ?? []) {
    if (await columnIsNullable(conn, table, column)) {
      presentCount++;
    } else {
      missing.push(`nullable column ${table}.${column}`);
    }
  }

  if (missing.length === 0) {
    return { status: 'complete' };
  }
  if (presentCount === 0 || migration.allowPartialRerun) {
    return { status: 'absent' };
  }
  return { status: 'partial', missing };
}

async function acquireAdvisoryLock(
  conn: MigrationConnectionLike,
  lockName: string,
  timeoutSeconds: number
): Promise<void> {
  const row = await queryFirst<{ acquired: number | string | null }>(
    conn,
    'SELECT GET_LOCK(?, ?) AS acquired',
    [lockName, timeoutSeconds]
  );

  if (row?.acquired === null || row?.acquired === undefined) {
    throw new Error(
      `Failed to acquire MySQL migration advisory lock "${lockName}" (GET_LOCK returned NULL).`
    );
  }

  const acquired = Number(row.acquired);
  if (acquired === 0) {
    throw new Error(
      `Timed out after ${timeoutSeconds}s waiting for MySQL migration advisory lock "${lockName}". Another backend instance may still be running migrations.`
    );
  }

  if (acquired !== 1) {
    throw new Error(
      `Unexpected GET_LOCK result (${String(row.acquired)}) for migration advisory lock "${lockName}".`
    );
  }
}

async function releaseAdvisoryLock(
  conn: MigrationConnectionLike,
  lockName: string
): Promise<void> {
  await conn.query('SELECT RELEASE_LOCK(?) AS released', [lockName]);
}

/**
 * Runs V1–V5 MySQL migrations safely and idempotently under a connection-scoped
 * MySQL advisory lock (GET_LOCK / RELEASE_LOCK) so concurrent Railway replicas
 * or service restarts cannot race on schema changes.
 *
 * Compatible with pre-existing Flyway-migrated databases: if all expected schema
 * objects for a migration already exist, it records the migration as baseline-applied.
 */
export async function runMigrations(options: RunMigrationsOptions = {}): Promise<void> {
  const createConnection =
    options.createConnection ?? (async () => (await createMigrationConnection()) as unknown as MigrationConnectionLike);
  const lockName = options.lockName ?? buildMigrationLockName();
  const lockTimeoutSeconds = options.lockTimeoutSeconds ?? DEFAULT_LOCK_TIMEOUT_SECONDS;
  const migrationsDir = options.migrationsDir ?? defaultMigrationsDir;
  const readMigrationFile =
    options.readMigrationFile ?? ((filePath: string) => fs.readFileSync(filePath, 'utf-8'));

  // Dedicated connection holds the connection-scoped GET_LOCK for the entire migration lifecycle.
  const migConn = await createConnection();
  let lockAcquired = false;

  try {
    await acquireAdvisoryLock(migConn, lockName, lockTimeoutSeconds);
    lockAcquired = true;

    await migConn.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(20) PRIMARY KEY,
        filename VARCHAR(255) NOT NULL,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const appliedRows = await queryRows<{ version: string }>(
      migConn,
      'SELECT version FROM schema_migrations'
    );
    const applied = new Set(appliedRows.map((r) => r.version));

    for (const m of MIGRATIONS) {
      if (applied.has(m.version)) continue;

      const schemaState = await inspectMigrationSchema(migConn, m);

      if (schemaState.status === 'partial') {
        throw new Error(
          `Migration ${m.version} (${m.file}) appears partially applied; missing schema objects: ${schemaState.missing.join(', ')}`
        );
      }

      if (schemaState.status === 'absent') {
        const sqlPath = path.join(migrationsDir, m.file);
        const sql = readMigrationFile(sqlPath);
        await migConn.query(sql);

        const postState = await inspectMigrationSchema(migConn, m);
        if (postState.status !== 'complete') {
          const detail =
            postState.status === 'partial'
              ? postState.missing.join(', ')
              : 'expected schema objects not found';
          throw new Error(
            `Migration ${m.version} (${m.file}) completed without creating required schema objects: ${detail}`
          );
        }
        console.log(`[DB] Applied migration ${m.file}`);
      } else {
        console.log(`[DB] Baseline-recorded existing schema for ${m.file}`);
      }

      await migConn.query(
        'INSERT INTO schema_migrations (version, filename) VALUES (?, ?)',
        [m.version, m.file]
      );
      applied.add(m.version);
    }
  } finally {
    if (lockAcquired) {
      try {
        await releaseAdvisoryLock(migConn, lockName);
      } catch (releaseErr) {
        console.warn(`[DB] Failed to release migration advisory lock "${lockName}":`, releaseErr);
      }
    }
    try {
      await migConn.end();
    } catch (closeErr) {
      console.warn('[DB] Failed to close migration connection cleanly:', closeErr);
    }
  }
}
