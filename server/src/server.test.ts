import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from './app.js';
import { calculateProratedRent, splitEquallyExact, scaleMoney } from './utils/money.js';
import { computeRecalculatedInvoice } from './services/invoiceService.js';
import { previewCsvImport } from './services/propertyService.js';
import { LoginRateLimiter } from './middleware/loginRateLimiter.js';
import { InvoiceStatus } from './models/enums.js';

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
        'Awaas Prime,Bengaluru,HSR Layout,First Floor,1,101,2,12000,AC',
        'Bad Prop,Bengaluru,HSR,First Floor,1,102,0,12000,AC',
      ].join('\n');

      const preview = previewCsvImport(csv);
      expect(preview.totalRows).toBe(2);
      expect(preview.validRows).toBe(1);
      expect(preview.errors).toHaveLength(1);
      expect(preview.errors[0].rowNumber).toBe(3);
      expect(preview.previewRows[0]).toMatchObject({
        propertyName: 'Awaas Prime',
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
  });
});
