import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildEnv, validateProductionConfig } from './env.js';

const mockPool = vi.hoisted(() => ({
  withTransaction: vi.fn(),
  queryOne: vi.fn(),
  execute: vi.fn(),
}));

vi.mock('../db/pool.js', () => ({
  withTransaction: mockPool.withTransaction,
  queryOne: mockPool.queryOne,
  execute: mockPool.execute,
}));

import { seedDatabase } from '../db/seed.js';

const STRONG_SESSION_SECRET = 's'.repeat(48);
const STRONG_OWNER_PASSWORD = 'N0t-Predictable!Prod#2029';
const VALID_PROD_DB_ENV = {
  MYSQLHOST: 'mysql.railway.internal',
  MYSQLPORT: '3306',
  MYSQLDATABASE: 'railway',
  MYSQLUSER: 'pgcrm_prod',
  MYSQLPASSWORD: 'StrongDbPassword!9876',
};

describe('Production seed configuration hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fails startup in production when SEED_ENABLED is not explicitly configured', () => {
    const prodEnv = buildEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: STRONG_SESSION_SECRET,
      ...VALID_PROD_DB_ENV,
    });

    expect(prodEnv.isProduction).toBe(true);
    expect(prodEnv.seedEnabledExplicit).toBe(false);
    expect(prodEnv.seedEnabled).toBe(false);
    expect(prodEnv.ownerPassword).toBe('');
    expect(prodEnv.ownerEmail).toBe('');
    expect(prodEnv.ownerName).toBe('');

    expect(() => validateProductionConfig(prodEnv)).toThrow(/SEED_ENABLED/i);
  });

  it('fails startup in production when SEED_ENABLED has an invalid value', () => {
    const prodEnv = buildEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: STRONG_SESSION_SECRET,
      SEED_ENABLED: 'maybe',
      ...VALID_PROD_DB_ENV,
    });

    expect(prodEnv.seedEnabledExplicit).toBe(false);
    expect(() => validateProductionConfig(prodEnv)).toThrow(/SEED_ENABLED/i);
  });

  it('fails startup in production when SEED_ENABLED=true but OWNER_PASSWORD, OWNER_EMAIL, or OWNER_NAME is missing', () => {
    const missingPassword = buildEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: STRONG_SESSION_SECRET,
      SEED_ENABLED: 'true',
      OWNER_EMAIL: 'admin@example.com',
      OWNER_NAME: 'Prod Owner',
      ...VALID_PROD_DB_ENV,
    });
    expect(missingPassword.ownerPassword).toBe('');
    expect(() => validateProductionConfig(missingPassword)).toThrow(/OWNER_PASSWORD/);

    const missingAll = buildEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: STRONG_SESSION_SECRET,
      SEED_ENABLED: 'true',
      ...VALID_PROD_DB_ENV,
    });
    expect(() => validateProductionConfig(missingAll)).toThrow(
      /OWNER_EMAIL.*OWNER_PASSWORD.*OWNER_NAME/
    );
  });

  it('rejects default/dev and weak passwords in production without leaking the password in error messages', () => {
    const badPasswords = [
      'PgCrm@2026',
      'pgcrm@2026',
      'Password@123',
      'shortA1!',
      'alllowercase123!',
      'ALLUPPERCASE123!',
      'NoSpecialChar123',
      'NoDigitsHere!!AA',
    ];

    for (const candidate of badPasswords) {
      const prodEnv = buildEnv({
        NODE_ENV: 'production',
        SESSION_SECRET: STRONG_SESSION_SECRET,
        SEED_ENABLED: 'true',
        OWNER_EMAIL: 'admin@example.com',
        OWNER_NAME: 'Prod Owner',
        OWNER_PASSWORD: candidate,
        ...VALID_PROD_DB_ENV,
      });

      let caught: Error | null = null;
      try {
        validateProductionConfig(prodEnv);
      } catch (err) {
        caught = err as Error;
      }

      expect(caught).not.toBeNull();
      expect(caught!.message).toMatch(/OWNER_PASSWORD/i);
      // Error message must never leak the actual password value
      expect(caught!.message).not.toContain(candidate);
    }
  });

  it('succeeds in production with SEED_ENABLED=true and valid strong owner credentials', () => {
    const prodEnv = buildEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: STRONG_SESSION_SECRET,
      SEED_ENABLED: 'true',
      OWNER_EMAIL: 'founder@skylinepg.in',
      OWNER_NAME: 'Skyline Admin',
      OWNER_PASSWORD: STRONG_OWNER_PASSWORD,
      ...VALID_PROD_DB_ENV,
    });

    expect(() => validateProductionConfig(prodEnv)).not.toThrow();
    expect(prodEnv.seedEnabled).toBe(true);
    expect(prodEnv.ownerEmail).toBe('founder@skylinepg.in');
    expect(prodEnv.ownerName).toBe('Skyline Admin');
  });

  it('succeeds in production with SEED_ENABLED=false and performs no owner seeding', async () => {
    const prodEnv = buildEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: STRONG_SESSION_SECRET,
      SEED_ENABLED: 'false',
      ...VALID_PROD_DB_ENV,
    });

    expect(() => validateProductionConfig(prodEnv)).not.toThrow();
    expect(prodEnv.seedEnabledExplicit).toBe(true);
    expect(prodEnv.seedEnabled).toBe(false);

    await seedDatabase(prodEnv);
    expect(mockPool.withTransaction).not.toHaveBeenCalled();
    expect(mockPool.execute).not.toHaveBeenCalled();
  });

  it('preserves convenient development defaults and seeded owner creation in non-production', async () => {
    const devEnv = buildEnv({
      NODE_ENV: 'development',
    });

    expect(devEnv.isProduction).toBe(false);
    expect(devEnv.seedEnabled).toBe(true);
    expect(devEnv.ownerEmail).toBe('owner@pgcrm.local');
    expect(devEnv.ownerPassword).toBe('PgCrm@2026');
    expect(devEnv.ownerName).toBe('Property Owner');
    expect(() => validateProductionConfig(devEnv)).not.toThrow();

    // Verify seeded owner creation & bcrypt hashing still work when DB has no owners
    mockPool.withTransaction.mockImplementation(async (fn: (conn: unknown) => Promise<void>) =>
      fn({})
    );
    mockPool.queryOne.mockResolvedValueOnce({ cnt: 0 });
    mockPool.execute
      .mockResolvedValueOnce({ insertId: 42 })
      .mockResolvedValueOnce({ insertId: 0 });

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      await seedDatabase(devEnv);
      expect(mockPool.withTransaction).toHaveBeenCalledTimes(1);
      expect(mockPool.execute).toHaveBeenCalledTimes(2);
      const insertArgs = mockPool.execute.mock.calls[0][1] as unknown[];
      expect(insertArgs[0]).toBe('Property Owner');
      expect(insertArgs[1]).toBe('owner@pgcrm.local');
      // Password must be bcrypt-hashed, never stored or logged in plaintext
      expect(typeof insertArgs[2]).toBe('string');
      expect(String(insertArgs[2])).toMatch(/^\$2[aby]\$/);
      for (const call of logSpy.mock.calls) {
        expect(call.join(' ')).not.toContain(devEnv.ownerPassword);
      }
    } finally {
      logSpy.mockRestore();
    }
  });
});

describe('MySQL production environment configuration hardening', () => {
  const baseProd = {
    NODE_ENV: 'production',
    SESSION_SECRET: STRONG_SESSION_SECRET,
    SEED_ENABLED: 'false',
  };

  it('supports explicit DB_* configuration in production including optional DB_SSL for AWS RDS', () => {
    const cfg = buildEnv({
      ...baseProd,
      DB_HOST: 'db.internal.pgcrm',
      DB_PORT: '3307',
      DB_NAME: 'pg_crm_prod',
      DB_USERNAME: 'crm_app',
      DB_PASSWORD: 'Prod#Secret@Password99',
      DB_POOL_SIZE: '20',
      DB_SSL: 'true',
      DB_SSL_REJECT_UNAUTHORIZED: 'true',
    });

    expect(() => validateProductionConfig(cfg)).not.toThrow();
    expect(cfg.db).toMatchObject({
      host: 'db.internal.pgcrm',
      port: 3307,
      database: 'pg_crm_prod',
      user: 'crm_app',
      password: 'Prod#Secret@Password99',
      connectionLimit: 20,
      ssl: true,
      sslRejectUnauthorized: true,
    });
  });

  it('supports Railway MYSQL* native variables in production', () => {
    const cfg = buildEnv({
      ...baseProd,
      MYSQLHOST: 'mysql.railway.internal',
      MYSQLPORT: '3306',
      MYSQLDATABASE: 'railway',
      MYSQLUSER: 'root',
      MYSQLPASSWORD: 'RailwayStrongPassword!2029',
    });

    expect(() => validateProductionConfig(cfg)).not.toThrow();
    expect(cfg.db).toMatchObject({
      host: 'mysql.railway.internal',
      port: 3306,
      database: 'railway',
      user: 'root',
      password: 'RailwayStrongPassword!2029',
    });
  });

  it('supports MYSQL_URL with URL-encoded special characters in credentials', () => {
    const rawPassword = 'P@ss#w0rd/with:special%chars+1';
    const encodedPassword = encodeURIComponent(rawPassword);
    const cfg = buildEnv({
      ...baseProd,
      MYSQL_URL: `mysql://rail%5Fuser:${encodedPassword}@mysql.railway.internal:3308/railway_prod`,
    });

    expect(() => validateProductionConfig(cfg)).not.toThrow();
    expect(cfg.db).toMatchObject({
      host: 'mysql.railway.internal',
      port: 3308,
      database: 'railway_prod',
      user: 'rail_user',
      password: rawPassword,
    });
  });

  it('fails startup in production when database password or host is missing or uses dev fallback', () => {
    const missingPassword = buildEnv({
      ...baseProd,
      MYSQLHOST: 'mysql.railway.internal',
      MYSQLPORT: '3306',
      MYSQLDATABASE: 'railway',
      MYSQLUSER: 'root',
    });
    expect(missingPassword.db.password).toBe('');
    expect(() => validateProductionConfig(missingPassword)).toThrow(/missing:.*password/i);

    const noDbVars = buildEnv({ ...baseProd });
    expect(noDbVars.db.host).toBe('');
    expect(noDbVars.db.database).toBe('');
    expect(noDbVars.db.user).toBe('');
    expect(noDbVars.db.password).toBe('');
    expect(() => validateProductionConfig(noDbVars)).toThrow(/host.*database.*user.*password/i);

    const devPassword = buildEnv({
      ...baseProd,
      MYSQLHOST: 'mysql.railway.internal',
      MYSQLDATABASE: 'railway',
      MYSQLUSER: 'root',
      MYSQLPASSWORD: 'pgcrm_pass_2026',
    });
    let errMsg = '';
    try {
      validateProductionConfig(devPassword);
    } catch (e) {
      errMsg = (e as Error).message;
    }
    expect(errMsg).toMatch(/default development credential/i);
    expect(errMsg).not.toContain('pgcrm_pass_2026');
  });

  it('fails startup in production on invalid database port values', () => {
    for (const badPort of ['notaport', '0', '-1', '70000', '3306abc']) {
      const cfg = buildEnv({
        ...baseProd,
        MYSQLHOST: 'mysql.railway.internal',
        MYSQLPORT: badPort,
        MYSQLDATABASE: 'railway',
        MYSQLUSER: 'root',
        MYSQLPASSWORD: 'StrongPassword!123',
      });
      expect(() => validateProductionConfig(cfg)).toThrow(/port/i);
    }
  });

  it('fails startup in production on malformed MYSQL_URL without leaking credentials in errors', () => {
    const secret = 'SuperSecretPassword999';
    const malformedUrls = [
      `not-a-valid-url://${secret}`,
      `http://root:${secret}@mysql.railway.internal:3306/railway`,
      `mysql://root:%ZZ${secret}@mysql.railway.internal:3306/railway`,
    ];

    for (const badUrl of malformedUrls) {
      const cfg = buildEnv({
        ...baseProd,
        MYSQL_URL: badUrl,
      });

      let caught: Error | null = null;
      try {
        validateProductionConfig(cfg);
      } catch (e) {
        caught = e as Error;
      }

      expect(caught).not.toBeNull();
      expect(caught!.message).toMatch(/MYSQL_URL.*malformed/i);
      expect(caught!.message).not.toContain(secret);
      expect(caught!.message).not.toContain(badUrl);
    }
  });

  it('preserves convenient localhost development defaults in non-production', () => {
    const devCfg = buildEnv({
      NODE_ENV: 'development',
    });

    expect(devCfg.isProduction).toBe(false);
    expect(devCfg.db).toMatchObject({
      host: '127.0.0.1',
      port: 3306,
      database: 'pg_crm',
      user: 'pgcrm',
      password: 'pgcrm_pass_2026',
      connectionLimit: 10,
    });
    expect(() => validateProductionConfig(devCfg)).not.toThrow();
  });
});
