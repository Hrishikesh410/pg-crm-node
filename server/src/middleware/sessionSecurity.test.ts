import { describe, it, expect, vi, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { buildEnv, validateProductionConfig } from '../config/env.js';

const mockDb = vi.hoisted(() => ({
  owner: null as {
    id: number;
    tenant_id: number;
    name: string;
    email: string;
    password_hash: string;
    phone: string | null;
    active: boolean;
    role: string;
  } | null,
}));

vi.mock('../db/pool.js', () => ({
  getPool: vi.fn(),
  query: vi.fn(async () => []),
  queryOne: vi.fn(async (sql: string) => {
    if (sql.includes('FROM owners')) {
      return mockDb.owner;
    }
    return null;
  }),
  execute: vi.fn(async () => ({ insertId: 1 })),
  withTransaction: vi.fn(async (fn: (conn: unknown) => Promise<unknown>) => fn({})),
}));

vi.mock('../services/brandingService.js', () => ({
  getTenantBranding: vi.fn(async () => ({
    brandName: 'Skyline PG',
    primaryColor: '#2563EB',
    secondaryColor: '#0F766E',
    accentColor: '#F59E0B',
    logoUrl: null,
    themeConfiguration: {},
  })),
  initializeTenantBrandingForNewOrg: vi.fn(),
}));

import { createApp } from '../app.js';

const STRONG_SECRET = 'p'.repeat(48);

describe('Express-session cookie security & Railway Nginx reverse-proxy auth', () => {
  beforeEach(async () => {
    const hash = await bcrypt.hash('ValidPass!2029', 4);
    mockDb.owner = {
      id: 7,
      tenant_id: 7,
      name: 'Railway Owner',
      email: 'owner@railwaypg.in',
      password_hash: hash,
      phone: null,
      active: true,
      role: 'ADMIN',
    };
  });

  it('enforces COOKIE_SECURE=true, SameSite=Lax, and trustProxy=1 by default in production', () => {
    const prodEnv = buildEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: STRONG_SECRET,
      SEED_ENABLED: 'false',
      MYSQLHOST: 'mysql.railway.internal',
      MYSQLPORT: '3306',
      MYSQLDATABASE: 'railway',
      MYSQLUSER: 'root',
      MYSQLPASSWORD: 'strong-db-password',
    });

    expect(prodEnv.cookieSecure).toBe(true);
    expect(prodEnv.cookieSameSite).toBe('lax');
    expect(prodEnv.sessionCookieName).toBe('PG_CRM_SESSION');
    expect(prodEnv.trustProxy).toBe(1);
    expect(() => validateProductionConfig(prodEnv)).not.toThrow();
  });

  it('fails startup if COOKIE_SECURE is explicitly false or invalid in production', () => {
    const explicitFalse = buildEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: STRONG_SECRET,
      SEED_ENABLED: 'false',
      COOKIE_SECURE: 'false',
    });
    expect(explicitFalse.cookieSecure).toBe(false);
    expect(() => validateProductionConfig(explicitFalse)).toThrow(/COOKIE_SECURE/i);

    const invalidVal = buildEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: STRONG_SECRET,
      SEED_ENABLED: 'false',
      COOKIE_SECURE: 'notabool',
    });
    expect(() => validateProductionConfig(invalidVal)).toThrow(/COOKIE_SECURE/i);
  });

  it('fails startup in production when SESSION_SECRET is missing, default, or weak', () => {
    const missingSecret = buildEnv({
      NODE_ENV: 'production',
      SEED_ENABLED: 'false',
    });
    expect(missingSecret.sessionSecret).toBe('');
    expect(() => validateProductionConfig(missingSecret)).toThrow(/SESSION_SECRET/i);

    const weakSecret = buildEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: 'too-short-secret',
      SEED_ENABLED: 'false',
    });
    expect(() => validateProductionConfig(weakSecret)).toThrow(/SESSION_SECRET/i);

    const blankSecret = buildEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: ' '.repeat(40),
      SEED_ENABLED: 'false',
    });
    expect(() => validateProductionConfig(blankSecret)).toThrow(/SESSION_SECRET/i);
  });

  it('issues Secure, HttpOnly, SameSite=Lax, Path=/ session cookie and authenticates through Nginx HTTPS proxy in production', async () => {
    const prodTestEnv = buildEnv({
      NODE_ENV: 'production',
      VITEST: '1', // keeps in-memory store for test while preserving all production cookie & proxy rules
      SESSION_SECRET: STRONG_SECRET,
      SEED_ENABLED: 'false',
      MYSQLHOST: 'mysql.railway.internal',
      MYSQLPORT: '3306',
      MYSQLDATABASE: 'railway',
      MYSQLUSER: 'root',
      MYSQLPASSWORD: 'strong-db-password',
    });
    expect(() => validateProductionConfig(prodTestEnv)).not.toThrow();

    const app = createApp(prodTestEnv);
    expect(app.get('trust proxy')).toBe(1);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .set('X-Forwarded-Proto', 'https')
      .set('X-Forwarded-For', '203.0.113.10')
      .send({ email: 'owner@railwaypg.in', password: 'ValidPass!2029' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.email).toBe('owner@railwaypg.in');

    const setCookies = (loginRes.headers['set-cookie'] ?? []) as unknown as string[];
    const sessionCookie = setCookies.find((c) => c.startsWith('PG_CRM_SESSION='));
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).toMatch(/;\s*HttpOnly/i);
    expect(sessionCookie).toMatch(/;\s*Secure/i);
    expect(sessionCookie).toMatch(/;\s*SameSite=Lax/i);
    expect(sessionCookie).not.toMatch(/;\s*SameSite=None/i);
    expect(sessionCookie).toMatch(/;\s*Path=\//i);

    // Subsequent authenticated request through the Nginx HTTPS proxy succeeds
    const cookieHeader = sessionCookie!.split(';')[0];
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('X-Forwarded-Proto', 'https')
      .set('X-Forwarded-For', '203.0.113.10, 10.0.0.2')
      .set('Cookie', [cookieHeader]);

    expect(meRes.status).toBe(200);
    expect(meRes.body.email).toBe('owner@railwaypg.in');
  });

  it('keeps HTTP local development functional without requiring HTTPS', async () => {
    const devEnv = buildEnv({
      NODE_ENV: 'development',
      VITEST: '1',
    });

    expect(devEnv.isProduction).toBe(false);
    expect(devEnv.cookieSecure).toBe(false);
    expect(devEnv.cookieSameSite).toBe('lax');
    expect(() => validateProductionConfig(devEnv)).not.toThrow();

    const app = createApp(devEnv);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'owner@railwaypg.in', password: 'ValidPass!2029' });

    expect(loginRes.status).toBe(200);

    const setCookies = (loginRes.headers['set-cookie'] ?? []) as unknown as string[];
    const sessionCookie = setCookies.find((c) => c.startsWith('PG_CRM_SESSION='));
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).toMatch(/;\s*HttpOnly/i);
    expect(sessionCookie).toMatch(/;\s*SameSite=Lax/i);
    expect(sessionCookie).toMatch(/;\s*Path=\//i);
    expect(sessionCookie).not.toMatch(/;\s*Secure/i);

    const cookieHeader = sessionCookie!.split(';')[0];
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', [cookieHeader]);

    expect(meRes.status).toBe(200);
    expect(meRes.body.email).toBe('owner@railwaypg.in');
  });
});
