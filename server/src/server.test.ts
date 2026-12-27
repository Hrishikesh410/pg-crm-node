import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from './app.js';
import { calculateProratedRent, splitEquallyExact, scaleMoney } from './utils/money.js';
import { computeRecalculatedInvoice } from './services/invoiceService.js';
import { previewCsvImport } from './services/propertyService.js';
import { LoginRateLimiter } from './middleware/loginRateLimiter.js';
import { InvoiceStatus } from './models/enums.js';
import {
  sanitizeBrandName,
  validateHexColor,
  sanitizeSvgBuffer,
  sanitizeThemeConfiguration,
} from './services/brandingService.js';
import { isBrandingAdmin, isDemoUser, resolveTenantId } from './middleware/security.js';
import { env, validateProductionConfig } from './config/env.js';
import {
  extractS3Key,
  isS3StorageRef,
  sanitizeContentDispositionFileName,
} from './services/storageService.js';

describe('PG CRM Node Server — Core Business Rules & Security', () => {
  describe('MoneyUtils parity', () => {
    it('splits electricity bills equally to the exact paisa without rounding drift', () => {
      const shares = splitEquallyExact(100, 3);
      expect(shares).toEqual([33.34, 33.33, 33.33]);
      expect(scaleMoney(shares.reduce((a, b) => a + b, 0))).toBe(100);

      const shares2 = splitEquallyExact(1000, 3);
      expect(shares2).toEqual([333.34, 333.33, 333.33]);
    });

    it('prorates mid-month joiners accurately and charges full rent for 1st-of-month or earlier', () => {
      // Joined before billing month -> full rent
      const full = calculateProratedRent(12000, '2026-01-15', '2026-02');
      expect(full).toEqual({ amount: 12000, prorated: false, billableDays: 28 });

      // Joined on 1st of month -> full rent
      const first = calculateProratedRent(12000, '2026-03-01', '2026-03');
      expect(first).toEqual({ amount: 12000, prorated: false, billableDays: 31 });

      // Joined mid-month (16th of 30-day month -> 15 billable days -> half rent)
      const mid = calculateProratedRent(12000, '2026-04-16', '2026-04');
      expect(mid).toEqual({ amount: 6000, prorated: true, billableDays: 15 });

      // Joined after billing month -> 0
      const after = calculateProratedRent(12000, '2026-05-01', '2026-04');
      expect(after).toEqual({ amount: 0, prorated: true, billableDays: 0 });
    });
  });

  describe('Invoice status recalculation parity', () => {
    it('transitions between ISSUED, PARTIALLY_PAID, PAID, OVERDUE, DRAFT, and VOID', () => {
      expect(
        computeRecalculatedInvoice({
          rentAmount: 10000,
          electricityAmount: 500,
          otherCharges: 0,
          paidAmount: 0,
          status: InvoiceStatus.ISSUED,
          dueDate: '2099-12-31',
        })
      ).toEqual({ totalAmount: 10500, balanceDue: 10500, status: InvoiceStatus.ISSUED });

      expect(
        computeRecalculatedInvoice({
          rentAmount: 10000,
          electricityAmount: 500,
          otherCharges: 0,
          paidAmount: 4000,
          status: InvoiceStatus.ISSUED,
          dueDate: '2099-12-31',
        })
      ).toEqual({ totalAmount: 10500, balanceDue: 6500, status: InvoiceStatus.PARTIALLY_PAID });

      expect(
        computeRecalculatedInvoice({
          rentAmount: 10000,
          electricityAmount: 500,
          otherCharges: 0,
          paidAmount: 10500,
          status: InvoiceStatus.ISSUED,
          dueDate: '2099-12-31',
        })
      ).toEqual({ totalAmount: 10500, balanceDue: 0, status: InvoiceStatus.PAID });

      expect(
        computeRecalculatedInvoice({
          rentAmount: 10000,
          electricityAmount: 0,
          otherCharges: 0,
          paidAmount: 0,
          status: InvoiceStatus.ISSUED,
          dueDate: '2020-01-01',
        })
      ).toEqual({ totalAmount: 10000, balanceDue: 10000, status: InvoiceStatus.OVERDUE });

      expect(
        computeRecalculatedInvoice({
          rentAmount: 10000,
          electricityAmount: 0,
          otherCharges: 0,
          paidAmount: 0,
          status: InvoiceStatus.VOID,
          dueDate: '2020-01-01',
        })
      ).toEqual({ totalAmount: 10000, balanceDue: 0, status: InvoiceStatus.VOID });
    });
  });

  describe('CSV import preview parity', () => {
    it('parses valid rows and reports row-level errors cleanly', () => {
      const csv = [
        'propertyName,city,address,floorName,floorNumber,roomNumber,sharingCapacity,baseRent,amenities',
        'Skyline Prime,Bengaluru,HSR Layout,First Floor,1,101,2,12000,AC',
        'Bad Prop,Bengaluru,HSR,First Floor,1,102,0,12000,AC',
      ].join('\n');

      const preview = previewCsvImport(csv);
      expect(preview.totalRows).toBe(2);
      expect(preview.validRows).toBe(1);
      expect(preview.errors).toHaveLength(1);
      expect(preview.errors[0].rowNumber).toBe(3);
      expect(preview.previewRows[0]).toMatchObject({
        propertyName: 'Skyline Prime',
        roomNumber: '101',
        sharingCapacity: 2,
        baseRent: 12000,
      });
    });
  });

  describe('LoginRateLimiter parity', () => {
    let limiter: LoginRateLimiter;

    beforeEach(() => {
      limiter = new LoginRateLimiter(3, 15);
    });

    it('blocks after max failed attempts and resets on success', () => {
      expect(limiter.getRetryAfterSeconds('127.0.0.1', 'owner@test.com')).toBe(0);
      limiter.recordFailure('127.0.0.1', 'owner@test.com');
      limiter.recordFailure('127.0.0.1', 'owner@test.com');
      expect(limiter.getRetryAfterSeconds('127.0.0.1', 'owner@test.com')).toBe(0);
      limiter.recordFailure('127.0.0.1', 'owner@test.com');
      expect(limiter.getRetryAfterSeconds('127.0.0.1', 'owner@test.com')).toBeGreaterThan(0);

      limiter.recordSuccess('127.0.0.1', 'owner@test.com');
      expect(limiter.getRetryAfterSeconds('127.0.0.1', 'owner@test.com')).toBe(0);
    });
  });

  describe('HTTP security, CSRF, headers, and auth endpoints', () => {
    const app = createApp();

    it('GET /api/health returns UP with security headers', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: 'UP', service: 'PG CRM' });
      expect(res.headers['x-frame-options']).toBe('DENY');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['permissions-policy']).toContain('camera=()');
    });

    it('GET /api/auth/csrf issues XSRF-TOKEN cookie and token payload', async () => {
      const res = await request(app).get('/api/auth/csrf');
      expect(res.status).toBe(200);
      expect(res.body.headerName).toBe('X-XSRF-TOKEN');
      expect(typeof res.body.token).toBe('string');
      expect(res.body.token.length).toBeGreaterThan(16);
      const setCookies = res.headers['set-cookie'] as unknown as string[] | undefined;
      expect(setCookies?.some((c) => c.startsWith('XSRF-TOKEN='))).toBe(true);
    });

    it('rejects unauthenticated access to protected API routes with 401', async () => {
      const res = await request(app).get('/api/properties');
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
    });

    it('rejects mutating requests without X-XSRF-TOKEN with 403', async () => {
      const res = await request(app).post('/api/properties').send({ name: 'Test' });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    });

    it('returns Spring-compatible VALIDATION_ERROR on invalid /api/auth/login body', async () => {
      const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email', password: '' });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.errors).toBeDefined();
      expect(res.body.errors.email).toBeDefined();
    });

    it('protects /api/branding endpoints against unauthenticated access and missing CSRF', async () => {
      const getRes = await request(app).get('/api/branding');
      expect(getRes.status).toBe(401);
      expect(getRes.body.code).toBe('UNAUTHORIZED');

      const putRes = await request(app).put('/api/branding').send({ brandName: 'Spoofed' });
      expect(putRes.status).toBe(403);
      expect(putRes.body.code).toBe('FORBIDDEN');
    });
  });

  describe('Multi-tenant branding validation, sanitization & RBAC', () => {
    it('sanitizes brand names and rejects too-short or invalid names', () => {
      expect(sanitizeBrandName('   Skyline   Coliving <script>  ')).toBe('Skyline Coliving script');
      expect(() => sanitizeBrandName(' A ')).toThrow(/between 2 and 80/i);
      expect(() => sanitizeBrandName('X'.repeat(81))).toThrow(/between 2 and 80/i);
    });

    it('validates strict 6-digit hex colors and rejects CSS injection', () => {
      expect(validateHexColor('#2563eb', 'primaryColor')).toBe('#2563EB');
      expect(() => validateHexColor('red; background:url(x)', 'primaryColor')).toThrow(/hex color/i);
      expect(() => validateHexColor('#FFF', 'primaryColor')).toThrow(/hex color/i);
    });

    it('allows clean SVG logos and rejects malicious SVGs with scripts or event handlers', () => {
      const cleanSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>');
      expect(sanitizeSvgBuffer(cleanSvg).toString('utf-8')).toContain('<svg');

      const scriptSvg = Buffer.from('<svg><script>alert(1)</script></svg>');
      expect(() => sanitizeSvgBuffer(scriptSvg)).toThrow(/disallowed scripts/i);

      const onloadSvg = Buffer.from('<svg onload="alert(1)"><rect width="10" height="10"/></svg>');
      expect(() => sanitizeSvgBuffer(onloadSvg)).toThrow(/disallowed scripts/i);

      const externalHrefSvg = Buffer.from('<svg><image href="https://evil.test/x.png"/></svg>');
      expect(() => sanitizeSvgBuffer(externalHrefSvg)).toThrow(/disallowed scripts/i);
    });

    it('strips unknown or unsafe keys from themeConfiguration JSON', () => {
      const sanitized = sanitizeThemeConfiguration({
        extractedColors: ['#2563eb', 'not-a-color', '#0f766e'],
        primaryHoverColor: '#1d4ed8',
        customCss: 'body { display: none; }',
      });
      expect(sanitized).toEqual({
        extractedColors: ['#2563EB', '#0F766E'],
        primaryHoverColor: '#1D4ED8',
      });
    });

    it('resolves tenant ownership and enforces ADMIN/OWNER branding permissions', () => {
      const admin = { id: 10, tenant_id: 10, name: 'Owner', email: 'o@pg.in', password_hash: '', phone: null, active: true, role: 'ADMIN' };
      const legacyOwner = { id: 4, tenant_id: null, name: 'Legacy', email: 'l@pg.in', password_hash: '', phone: null, active: true };
      const warden = { id: 11, tenant_id: 10, name: 'Warden', email: 'w@pg.in', password_hash: '', phone: null, active: true, role: 'WARDEN' };

      expect(resolveTenantId(admin)).toBe(10);
      expect(resolveTenantId(legacyOwner)).toBe(4);
      expect(resolveTenantId(warden)).toBe(10);

      expect(isBrandingAdmin(admin)).toBe(true);
      expect(isBrandingAdmin(legacyOwner)).toBe(true);
      expect(isBrandingAdmin(warden)).toBe(false);
    });
  });

  describe('Railway production readiness (config validation & S3 storage helpers)', () => {
    it('fails fast in production when SESSION_SECRET is default/short or S3 vars are missing', () => {
      expect(() =>
        validateProductionConfig({
          ...env,
          isProduction: true,
          sessionSecret: 'short',
        })
      ).toThrow(/SESSION_SECRET/i);

      expect(() =>
        validateProductionConfig({
          ...env,
          isProduction: true,
          sessionSecret: 'a'.repeat(48),
          cookieSecure: true,
          seedEnabledExplicit: true,
          seedEnabled: false,
          db: {
            ...env.db,
            host: 'mysql.railway.internal',
            port: 3306,
            database: 'railway',
            user: 'root',
            password: 'strong-prod-db-password',
          },
          storage: {
            ...env.storage,
            driver: 's3',
            s3Endpoint: '',
            s3Bucket: '',
            s3AccessKeyId: '',
            s3SecretAccessKey: '',
          },
        })
      ).toThrow(/STORAGE_DRIVER=s3/i);

      expect(() =>
        validateProductionConfig({
          ...env,
          isProduction: true,
          sessionSecret: 'a'.repeat(48),
          cookieSecure: true,
          seedEnabledExplicit: true,
          seedEnabled: false,
          db: {
            ...env.db,
            host: 'mysql.railway.internal',
            port: 3306,
            database: 'railway',
            user: 'root',
            password: 'strong-prod-db-password',
          },
          storage: {
            ...env.storage,
            driver: 's3',
            s3Endpoint: 'https://storage.railway.app',
            s3Bucket: 'pg-crm-files',
            s3AccessKeyId: 'key',
            s3SecretAccessKey: 'secret',
          },
        })
      ).not.toThrow();
    });

    it('parses S3 storage references and sanitizes Content-Disposition filenames', () => {
      expect(isS3StorageRef('s3://tenants/10/branding/logo.png')).toBe(true);
      expect(isS3StorageRef('/app/uploads/logo.png')).toBe(false);
      expect(extractS3Key('s3://tenants/10/branding/logo.png')).toBe('tenants/10/branding/logo.png');

      expect(sanitizeContentDispositionFileName('id"proof\r\nEvil.pdf')).toBe('id_proof__Evil.pdf');
    });

    it('identifies shared portfolio demo account and exposes public auth config', async () => {
      expect(isDemoUser({ email: 'DEMO@pgcrm.local' }, 'demo@pgcrm.local')).toBe(true);
      expect(isDemoUser({ email: 'friend@pg.in' }, 'demo@pgcrm.local')).toBe(false);
      expect(isDemoUser({ email: 'demo@pgcrm.local' }, '')).toBe(false);

      const app = createApp();
      const res = await request(app).get('/api/auth/config');
      expect(res.status).toBe(200);
      expect(typeof res.body.registrationEnabled).toBe('boolean');
      expect(typeof res.body.inviteCodeRequired).toBe('boolean');
    });
  });
});
