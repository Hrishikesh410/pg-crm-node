import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createMigrationConnection, execute, query, queryOne } from './pool.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = fs.existsSync(path.join(__dirname, 'migrations'))
  ? path.join(__dirname, 'migrations')
  : path.resolve(__dirname, '../../src/db/migrations');

const MIGRATIONS = [
  { version: 'V1', file: 'V1__init_schema.sql', checkTable: 'owners' },
  { version: 'V2', file: 'V2__bookings_notice_and_reserved_beds.sql', checkTable: 'bookings' },
  { version: 'V3', file: 'V3__resident_documents_and_simple_ops.sql', checkTable: 'resident_documents' },
  { version: 'V4', file: 'V4__make_booking_bed_and_movein_optional.sql', checkNullableCol: { table: 'bookings', col: 'bed_id' } },
  { version: 'V5', file: 'V5__tenant_branding_and_roles.sql', checkTable: 'tenant_branding' },
];

async function tableExists(tableName: string): Promise<boolean> {
  const row = await queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?`,
    [tableName]
  );
  return Number(row?.cnt ?? 0) > 0;
}

async function columnIsNullable(tableName: string, colName: string): Promise<boolean> {
  const row = await queryOne<{ is_nullable: string }>(
    `SELECT IS_NULLABLE AS is_nullable FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    [tableName, colName]
  );
  return row?.is_nullable === 'YES';
}

/**
 * Runs V1–V4 MySQL migrations idempotently.
 * Compatible with existing Flyway-migrated databases from the Spring Boot app:
 * if a migration's target schema already exists, it records it as applied without re-running.
 */
export async function runMigrations(): Promise<void> {
  await execute(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(20) PRIMARY KEY,
      filename VARCHAR(255) NOT NULL,
      applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const appliedRows = await query<{ version: string }>('SELECT version FROM schema_migrations');
  const applied = new Set(appliedRows.map((r) => r.version));

  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue;

    // Flyway compatibility check for pre-existing databases
    let alreadyInSchema = false;
    if (m.checkTable) {
      alreadyInSchema = await tableExists(m.checkTable);
    } else if (m.checkNullableCol) {
      alreadyInSchema = await columnIsNullable(m.checkNullableCol.table, m.checkNullableCol.col);
    }

    if (!alreadyInSchema) {
      const sqlPath = path.join(migrationsDir, m.file);
      const sql = fs.readFileSync(sqlPath, 'utf-8');
      const migConn = await createMigrationConnection();
      try {
        await migConn.query(sql);
      } finally {
        await migConn.end();
      }
      console.log(`[DB] Applied migration ${m.file}`);
    } else {
      console.log(`[DB] Baseline-recorded existing schema for ${m.file}`);
    }

    await execute('INSERT INTO schema_migrations (version, filename) VALUES (?, ?)', [m.version, m.file]);
  }
}
