import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  buildMigrationLockName,
  MIGRATIONS,
  runMigrations,
  type MigrationConnectionLike,
} from './migrate.js';

interface LockWaiter {
  connId: number;
  resolve: (acquired: boolean) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Stateful in-memory MySQL 8.0 simulator accurately modeling:
 * - Connection-scoped GET_LOCK / RELEASE_LOCK (with ownership checks, waiting, timeout, and drop cleanup)
 * - schema_migrations table
 * - information_schema.tables & information_schema.columns for V1–V5
 */
class MockMySqlServer {
  public appliedMigrations: Array<{ version: string; filename: string }> = [];
  public tables = new Set<string>();
  public columns = new Map<string, { nullable: boolean }>(); // key: "table.column"
  public executedFiles: string[] = [];
  public lockEvents: Array<{ connId: number; action: 'GET_LOCK' | 'RELEASE_LOCK'; result: number }> = [];
  public releaseFromWrongConnection = false;

  private nextConnId = 1;
  private locks = new Map<string, number>(); // lockName -> owning connId
  private waiters = new Map<string, LockWaiter[]>();

  public failOnVersion: string | null = null;
  public dropConnectionOnVersion: string | null = null;
  public executionDelayMs = 0;

  public seedAllSchema(): void {
    for (const m of MIGRATIONS) {
      this.applySchemaForVersion(m.version);
    }
  }

  public applySchemaForVersion(version: string): void {
    const def = MIGRATIONS.find((m) => m.version === version);
    if (!def) return;
    for (const t of def.requiredTables ?? []) {
      this.tables.add(t);
    }
    for (const c of def.requiredColumns ?? []) {
      this.columns.set(`${c.table}.${c.column}`, { nullable: false });
    }
    for (const c of def.requiredNullableColumns ?? []) {
      this.columns.set(`${c.table}.${c.column}`, { nullable: true });
    }
  }

  public holdLockExternally(lockName: string, externalConnId = 999): () => void {
    this.locks.set(lockName, externalConnId);
    return () => {
      if (this.locks.get(lockName) === externalConnId) {
        this.locks.delete(lockName);
        this.wakeNextWaiter(lockName);
      }
    };
  }

  private wakeNextWaiter(lockName: string): void {
    const queue = this.waiters.get(lockName);
    if (!queue || queue.length === 0) return;
    const next = queue.shift()!;
    clearTimeout(next.timer);
    this.locks.set(lockName, next.connId);
    next.resolve(true);
  }

  private releaseLocksOwnedBy(connId: number): void {
    for (const [lockName, ownerId] of Array.from(this.locks.entries())) {
      if (ownerId === connId) {
        this.locks.delete(lockName);
        this.wakeNextWaiter(lockName);
      }
    }
  }

  public createConnection = async (): Promise<MigrationConnectionLike> => {
    const connId = this.nextConnId++;
    let closed = false;
    let dropped = false;

    const conn: MigrationConnectionLike = {
      query: async (sql: string, params: unknown[] = []): Promise<[unknown, unknown]> => {
        if (closed || dropped) {
          throw Object.assign(new Error('Cannot enqueue Query after fatal error.'), {
            code: 'PROTOCOL_CONNECTION_LOST',
          });
        }

        const norm = sql.replace(/\s+/g, ' ').trim();

        // GET_LOCK(?, ?)
        if (norm === 'SELECT GET_LOCK(?, ?) AS acquired') {
          const [lockName, timeoutSec] = params as [string, number];
          const currentOwner = this.locks.get(lockName);
          if (currentOwner === undefined || currentOwner === connId) {
            this.locks.set(lockName, connId);
            this.lockEvents.push({ connId, action: 'GET_LOCK', result: 1 });
            return [[{ acquired: 1 }], undefined];
          }

          // Wait up to timeoutSec (scaled in ms for fast unit tests: 1s => 40ms if timeoutSec <= 1)
          const waitMs = timeoutSec <= 0 ? 0 : Math.min(timeoutSec * 1000, 100);
          const acquired = await new Promise<boolean>((resolve) => {
            const queue = this.waiters.get(lockName) ?? [];
            const waiter: LockWaiter = {
              connId,
              resolve,
              timer: setTimeout(() => {
                const idx = queue.indexOf(waiter);
                if (idx >= 0) queue.splice(idx, 1);
                resolve(false);
              }, waitMs),
            };
            queue.push(waiter);
            this.waiters.set(lockName, queue);
          });

          const res = acquired ? 1 : 0;
          this.lockEvents.push({ connId, action: 'GET_LOCK', result: res });
          return [[{ acquired: res }], undefined];
        }

        // RELEASE_LOCK(?)
        if (norm === 'SELECT RELEASE_LOCK(?) AS released') {
          const [lockName] = params as [string];
          const ownerId = this.locks.get(lockName);
          if (ownerId !== connId) {
            if (ownerId !== undefined) {
              this.releaseFromWrongConnection = true;
            }
            this.lockEvents.push({ connId, action: 'RELEASE_LOCK', result: 0 });
            return [[{ released: 0 }], undefined];
          }
          this.locks.delete(lockName);
          this.lockEvents.push({ connId, action: 'RELEASE_LOCK', result: 1 });
          this.wakeNextWaiter(lockName);
          return [[{ released: 1 }], undefined];
        }

        // CREATE TABLE IF NOT EXISTS schema_migrations
        if (norm.startsWith('CREATE TABLE IF NOT EXISTS schema_migrations')) {
          this.tables.add('schema_migrations');
          return [{}, undefined];
        }

        // SELECT version FROM schema_migrations
        if (norm === 'SELECT version FROM schema_migrations') {
          return [this.appliedMigrations.map((m) => ({ version: m.version })), undefined];
        }

        // INSERT INTO schema_migrations
        if (norm === 'INSERT INTO schema_migrations (version, filename) VALUES (?, ?)') {
          const [version, filename] = params as [string, string];
          if (this.appliedMigrations.some((m) => m.version === version)) {
            throw Object.assign(new Error(`Duplicate entry '${version}' for key 'PRIMARY'`), {
              code: 'ER_DUP_ENTRY',
            });
          }
          this.appliedMigrations.push({ version, filename });
          return [{}, undefined];
        }

        // information_schema.tables
        if (norm.includes('FROM information_schema.tables')) {
          const [tableName] = params as [string];
          return [[{ cnt: this.tables.has(tableName) ? 1 : 0 }], undefined];
        }

        // information_schema.columns (COUNT)
        if (norm.includes('COUNT(*) AS cnt FROM information_schema.columns')) {
          const [tableName, colName] = params as [string, string];
          return [[{ cnt: this.columns.has(`${tableName}.${colName}`) ? 1 : 0 }], undefined];
        }

        // information_schema.columns (IS_NULLABLE)
        if (norm.includes('IS_NULLABLE AS is_nullable FROM information_schema.columns')) {
          const [tableName, colName] = params as [string, string];
          const col = this.columns.get(`${tableName}.${colName}`);
          return [col ? [{ is_nullable: col.nullable ? 'YES' : 'NO' }] : [], undefined];
        }

        // Simulated migration SQL execution (tagged by our test readMigrationFile)
        const match = norm.match(/^-- MIGRATION:(V\d+):(\S+)/);
        if (match) {
          const [, version, file] = match;
          if (this.executionDelayMs > 0) {
            await new Promise((r) => setTimeout(r, this.executionDelayMs));
          }
          if (this.dropConnectionOnVersion === version) {
            dropped = true;
            // MySQL automatically releases connection-scoped advisory locks when the session drops
            this.releaseLocksOwnedBy(connId);
            throw Object.assign(new Error('Connection lost: The server closed the connection.'), {
              code: 'PROTOCOL_CONNECTION_LOST',
            });
          }
          if (this.failOnVersion === version) {
            throw new Error(`Simulated SQL syntax/constraint error in ${version}`);
          }
          this.executedFiles.push(file);
          this.applySchemaForVersion(version);
          return [{}, undefined];
        }

        throw new Error(`Unhandled SQL in MockMySqlServer: ${norm}`);
      },
      end: async (): Promise<void> => {
        if (dropped) {
          throw new Error('Connection already closed due to fatal error.');
        }
        closed = true;
        this.releaseLocksOwnedBy(connId);
      },
    };

    return conn;
  };
}

describe('MySQL migration runner advisory lock & concurrency hardening', () => {
  let server: MockMySqlServer;
  const fakeReadMigrationFile = (filePath: string) => {
    const file = filePath.split(/[\\/]/).pop()!;
    const version = file.split('__')[0];
    return `-- MIGRATION:${version}:${file}`;
  };

  beforeEach(() => {
    server = new MockMySqlServer();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('migrates a fresh database in exact V1-V5 order under a single connection-scoped advisory lock', async () => {
    await runMigrations({
      createConnection: server.createConnection,
      readMigrationFile: fakeReadMigrationFile,
    });

    expect(server.executedFiles).toEqual(MIGRATIONS.map((m) => m.file));
    expect(server.appliedMigrations.map((m) => m.version)).toEqual(['V1', 'V2', 'V3', 'V4', 'V5']);

    // Verify GET_LOCK and RELEASE_LOCK ran on the exact same connection
    expect(server.lockEvents).toHaveLength(2);
    expect(server.lockEvents[0]).toMatchObject({ action: 'GET_LOCK', result: 1 });
    expect(server.lockEvents[1]).toMatchObject({
      connId: server.lockEvents[0].connId,
      action: 'RELEASE_LOCK',
      result: 1,
    });
    expect(server.releaseFromWrongConnection).toBe(false);
  });

  it('skips SQL execution on an already migrated database and baseline-records valid Flyway schemas', async () => {
    // 1) Already migrated database
    server.seedAllSchema();
    server.appliedMigrations = MIGRATIONS.map((m) => ({ version: m.version, filename: m.file }));

    await runMigrations({
      createConnection: server.createConnection,
      readMigrationFile: fakeReadMigrationFile,
    });

    expect(server.executedFiles).toEqual([]);
    expect(server.appliedMigrations).toHaveLength(5);

    // 2) Pre-existing Flyway schema (no schema_migrations rows yet) -> baseline-recorded cleanly
    server.appliedMigrations = [];
    await runMigrations({
      createConnection: server.createConnection,
      readMigrationFile: fakeReadMigrationFile,
    });
    expect(server.executedFiles).toEqual([]);
    expect(server.appliedMigrations.map((m) => m.version)).toEqual(['V1', 'V2', 'V3', 'V4', 'V5']);

    // 3) Partially applied V5 schema (owners.tenant_id exists but tenant_branding missing) fails fast
    const partialServer = new MockMySqlServer();
    for (const v of ['V1', 'V2', 'V3', 'V4']) {
      partialServer.applySchemaForVersion(v);
      const def = MIGRATIONS.find((m) => m.version === v)!;
      partialServer.appliedMigrations.push({ version: def.version, filename: def.file });
    }
    partialServer.columns.set('owners.tenant_id', { nullable: true });

    await expect(
      runMigrations({
        createConnection: partialServer.createConnection,
        readMigrationFile: fakeReadMigrationFile,
      })
    ).rejects.toThrow(/V5.*partially applied.*tenant_branding/i);
    expect(partialServer.appliedMigrations.map((m) => m.version)).not.toContain('V5');
  });

  it('serializes two simultaneous migration attempts so migrations run exactly once', async () => {
    server.executionDelayMs = 15;

    await Promise.all([
      runMigrations({
        createConnection: server.createConnection,
        readMigrationFile: fakeReadMigrationFile,
        lockTimeoutSeconds: 5,
      }),
      runMigrations({
        createConnection: server.createConnection,
        readMigrationFile: fakeReadMigrationFile,
        lockTimeoutSeconds: 5,
      }),
    ]);

    // Migrations executed exactly once across both concurrent replicas
    expect(server.executedFiles).toEqual(MIGRATIONS.map((m) => m.file));
    expect(server.appliedMigrations.map((m) => m.version)).toEqual(['V1', 'V2', 'V3', 'V4', 'V5']);
    expect(server.releaseFromWrongConnection).toBe(false);

    // First connection acquired & released before second connection acquired & released
    const gets = server.lockEvents.filter((e) => e.action === 'GET_LOCK');
    const releases = server.lockEvents.filter((e) => e.action === 'RELEASE_LOCK');
    expect(gets).toHaveLength(2);
    expect(releases).toHaveLength(2);
    expect(gets[0].connId).not.toBe(gets[1].connId);
    expect(releases[0].connId).toBe(gets[0].connId);
    expect(releases[1].connId).toBe(gets[1].connId);
  });

  it('does not record a failed migration, stops subsequent migrations, and releases the lock', async () => {
    server.failOnVersion = 'V3';

    await expect(
      runMigrations({
        createConnection: server.createConnection,
        readMigrationFile: fakeReadMigrationFile,
      })
    ).rejects.toThrow(/Simulated SQL syntax\/constraint error in V3/);

    expect(server.executedFiles).toEqual([
      'V1__init_schema.sql',
      'V2__bookings_notice_and_reserved_beds.sql',
    ]);
    expect(server.appliedMigrations.map((m) => m.version)).toEqual(['V1', 'V2']);

    // Lock was still released in finally on the same connection
    expect(server.lockEvents).toHaveLength(2);
    expect(server.lockEvents[0]).toMatchObject({ action: 'GET_LOCK', result: 1 });
    expect(server.lockEvents[1]).toMatchObject({
      connId: server.lockEvents[0].connId,
      action: 'RELEASE_LOCK',
      result: 1,
    });
  });

  it('fails gracefully on lock acquisition timeout without releasing another connection lock', async () => {
    const lockName = buildMigrationLockName('pg_crm_test');
    const releaseExternal = server.holdLockExternally(lockName);

    try {
      await expect(
        runMigrations({
          createConnection: server.createConnection,
          readMigrationFile: fakeReadMigrationFile,
          lockName,
          lockTimeoutSeconds: 1,
        })
      ).rejects.toThrow(/Timed out.*advisory lock/i);

      expect(server.executedFiles).toEqual([]);
      expect(server.releaseFromWrongConnection).toBe(false);
      // RELEASE_LOCK must never be called when GET_LOCK timed out
      expect(server.lockEvents.filter((e) => e.action === 'RELEASE_LOCK')).toHaveLength(0);
    } finally {
      releaseExternal();
    }
  });

  it('handles connection interruption cleanly without masking the error or recording the interrupted migration', async () => {
    server.dropConnectionOnVersion = 'V2';

    await expect(
      runMigrations({
        createConnection: server.createConnection,
        readMigrationFile: fakeReadMigrationFile,
      })
    ).rejects.toThrow(/Connection lost/i);

    // V1 succeeded and was recorded; V2 was interrupted and must NOT be recorded
    expect(server.appliedMigrations.map((m) => m.version)).toEqual(['V1']);

    // Because MySQL auto-releases the lock on disconnect, a subsequent run on a fresh connection succeeds
    server.dropConnectionOnVersion = null;
    await runMigrations({
      createConnection: server.createConnection,
      readMigrationFile: fakeReadMigrationFile,
    });

    expect(server.appliedMigrations.map((m) => m.version)).toEqual(['V1', 'V2', 'V3', 'V4', 'V5']);
  });
});
