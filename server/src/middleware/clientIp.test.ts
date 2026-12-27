import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import request from 'supertest';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { buildEnv, validateProductionConfig } from '../config/env.js';

vi.mock('../db/pool.js', () => ({
  getPool: vi.fn(),
  query: vi.fn(async () => []),
  queryOne: vi.fn(async () => null),
  execute: vi.fn(async () => ({ insertId: 1 })),
  withTransaction: vi.fn(async (fn: (conn: unknown) => Promise<unknown>) => fn({})),
}));

import { createApp } from '../app.js';
import { extractClientIp } from '../controllers/authController.js';
import { loginRateLimiter } from './loginRateLimiter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

function createIpProbeApp(trustProxy: number | false) {
  const app = express();
  app.set('trust proxy', trustProxy);
  app.get('/probe-ip', (req, res) => {
    res.json({ ip: extractClientIp(req), expressIp: req.ip });
  });
  return app;
}

describe('Client IP extraction & reverse-proxy trust hardening', () => {
  beforeEach(() => {
    loginRateLimiter.reset();
  });

  it('normal request through Nginx (production trust proxy = 1) extracts the verified client IP', async () => {
    const prodEnv = buildEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: 'x'.repeat(48),
      SEED_ENABLED: 'false',
      MYSQLHOST: 'mysql.railway.internal',
      MYSQLPORT: '3306',
      MYSQLDATABASE: 'railway',
      MYSQLUSER: 'root',
      MYSQLPASSWORD: 'strong-db-password',
    });
    expect(prodEnv.trustProxy).toBe(1);
    expect(() => validateProductionConfig(prodEnv)).not.toThrow();

    const app = createIpProbeApp(prodEnv.trustProxy);
    const res = await request(app)
      .get('/probe-ip')
      .set('X-Forwarded-For', '203.0.113.50');

    expect(res.status).toBe(200);
    expect(res.body.ip).toBe('203.0.113.50');
  });

  it('prevents spoofed X-Forwarded-For headers from bypassing IP extraction or login rate limiting', async () => {
    const prodEnv = buildEnv({
      NODE_ENV: 'production',
      VITEST: '1',
      SESSION_SECRET: 'x'.repeat(48),
      SEED_ENABLED: 'false',
      LOGIN_MAX_ATTEMPTS: '3',
    });
    const app = createApp(prodEnv);

    // Attacker rotates a spoofed leftmost X-Forwarded-For IP on every attempt while real IP stays 203.0.113.77
    for (let i = 1; i <= 5; i++) {
      const res = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-Proto', 'https')
        .set('X-Forwarded-For', `198.51.100.${i}, 203.0.113.77`)
        .send({ email: 'victim@pg.in', password: 'wrong-password' });
      expect(res.status).toBe(401);
    }

    // Next attempt from same real IP with yet another spoofed prefix MUST be rate-limited (429)
    const blocked = await request(app)
      .post('/api/auth/login')
      .set('X-Forwarded-Proto', 'https')
      .set('X-Forwarded-For', '198.51.100.99, 203.0.113.77')
      .send({ email: 'victim@pg.in', password: 'wrong-password' });

    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');
  });

  it('extracts only the trusted rightmost IP when multiple X-Forwarded-For values are present', async () => {
    const app = createIpProbeApp(1);
    const res = await request(app)
      .get('/probe-ip')
      .set('X-Forwarded-For', '198.51.100.1, 198.51.100.2, 203.0.113.88');

    expect(res.status).toBe(200);
    expect(res.body.ip).toBe('203.0.113.88');
  });

  it('handles direct backend requests safely without X-Forwarded-For and ignores spoofed headers when trust proxy is disabled', async () => {
    // 1) Direct request with trust proxy = 1 and no X-Forwarded-For header -> socket IP
    const proxiedApp = createIpProbeApp(1);
    const directNoHeader = await request(proxiedApp).get('/probe-ip');
    expect(directNoHeader.status).toBe(200);
    expect(['127.0.0.1', '::1']).toContain(directNoHeader.body.ip);

    // 2) Direct request with trust proxy = false and spoofed X-Forwarded-For -> ignores header
    const directApp = createIpProbeApp(false);
    const directSpoofed = await request(directApp)
      .get('/probe-ip')
      .set('X-Forwarded-For', '1.2.3.4');
    expect(directSpoofed.status).toBe(200);
    expect(['127.0.0.1', '::1']).toContain(directSpoofed.body.ip);
    expect(directSpoofed.body.ip).not.toBe('1.2.3.4');
  });

  it('keeps local development functional without Railway networking and ignores spoofed X-Forwarded-For by default', async () => {
    const devEnv = buildEnv({
      NODE_ENV: 'development',
      VITEST: '1',
    });

    expect(devEnv.isProduction).toBe(false);
    expect(devEnv.trustProxy).toBe(false);

    const app = createIpProbeApp(devEnv.trustProxy);
    const res = await request(app)
      .get('/probe-ip')
      .set('X-Forwarded-For', '203.0.113.200');

    expect(res.status).toBe(200);
    expect(['127.0.0.1', '::1']).toContain(res.body.ip);
  });

  it('rejects unrestricted TRUST_PROXY=true in production', () => {
    const unrestricted = buildEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: 'x'.repeat(48),
      SEED_ENABLED: 'false',
      TRUST_PROXY: 'true',
    });
    expect(() => validateProductionConfig(unrestricted)).toThrow(/TRUST_PROXY/i);
  });

  it('configures client/nginx.conf.template as a trusted forwarding boundary', () => {
    const nginxTemplate = fs.readFileSync(
      path.join(repoRoot, 'client/nginx.conf.template'),
      'utf-8'
    );
    expect(nginxTemplate).toContain('real_ip_header X-Forwarded-For;');
    expect(nginxTemplate).toContain('real_ip_recursive on;');
    expect(nginxTemplate).toContain('set_real_ip_from 100.64.0.0/10;');
    expect(nginxTemplate).toContain('proxy_set_header X-Forwarded-For $remote_addr;');
    expect(nginxTemplate).not.toContain('proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;');
  });
});
