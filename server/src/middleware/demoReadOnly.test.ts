import bcrypt from 'bcryptjs';
import request from 'supertest';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { buildEnv } from '../config/env.js';

interface MockOwner {
  id: number;
  tenant_id: number;
  name: string;
  email: string;
  password_hash: string;
  phone: string | null;
  active: boolean;
  role: string;
}

const mockOwners = vi.hoisted(() => ({
  byEmail: new Map<string, MockOwner>(),
  mutationCalls: 0,
}));

vi.mock('../db/pool.js', () => ({
  getPool: vi.fn(),
  query: vi.fn(async () => []),
  queryOne: vi.fn(async (sql: string, params: unknown[] = []) => {
    const norm = sql.replace(/\s+/g, ' ').trim();
    if (norm.includes('FROM owners WHERE LOWER(email) = LOWER(?)')) {
      const email = String(params[0] ?? '').toLowerCase();
      return mockOwners.byEmail.get(email) ?? null;
    }
    if (norm.includes('FROM residents WHERE id = ?')) {
      return {
        id: 1,
        owner_id: 2,
        full_name: 'Normal Resident',
        mobile: '9876543210',
        email: null,
        gender: null,
        date_of_birth: null,
        permanent_address: null,
        current_address: null,
        emergency_contact_name: null,
        emergency_contact_phone: null,
        emergency_contact_relation: null,
        id_document_type: null,
        id_document_number: null,
        document_verification_status: 'PENDING',
        status: 'PROSPECT',
        notes: null,
      };
    }
    return null;
  }),
  execute: vi.fn(async () => {
    mockOwners.mutationCalls++;
    return { insertId: 1 };
  }),
  withTransaction: vi.fn(async (fn: (conn: unknown) => Promise<unknown>) => fn({})),
}));

vi.mock('../services/brandingService.js', () => ({
  getTenantBranding: vi.fn(async (tenantId: number) => ({
    id: 1,
    tenantId,
    brandName: 'Demo PG',
    logoUrl: null,
    themeMode: 'light',
    themePreset: 'default',
    primaryColor: '#C24D33',
    secondaryColor: '#1E8393',
    accentColor: '#0F3941',
    backgroundColor: '#FAF7F2',
    surfaceColor: '#FFFFFF',
    textColor: '#0F172A',
    mutedColor: '#64748B',
    borderColor: '#E2E8E9',
    sidebarBackground: '#F0F8F9',
    sidebarText: '#16444D',
    themeConfiguration: {},
    onboardingCompleted: true,
    needsOnboarding: false,
    hasCustomBranding: false,
    createdAt: null,
    updatedAt: null,
  })),
  initializeTenantBrandingForNewOrg: vi.fn(),
  upsertTenantBranding: vi.fn(async (tenantId: number) => ({ tenantId, brandName: 'Updated PG' })),
  uploadTenantLogo: vi.fn(),
  deleteTenantLogo: vi.fn(),
  resetTenantBranding: vi.fn(),
  loadTenantLogoFile: vi.fn(),
}));

import { createApp } from '../app.js';

async function loginWithCsrf(app: ReturnType<typeof createApp>, email: string, password: string) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf');
  const csrfToken = csrfRes.body.token as string;
  const loginRes = await agent
    .post('/api/auth/login')
    .set('X-XSRF-TOKEN', csrfToken)
    .send({ email, password });
  expect(loginRes.status).toBe(200);
  return { agent, csrfToken };
}

describe('Portfolio demo account read-only enforcement', () => {
  const DEMO_EMAIL = 'demo@pgcrm.local';
  const FRIEND_EMAIL = 'friend@realpg.in';
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    mockOwners.byEmail.clear();
    mockOwners.mutationCalls = 0;

    const passwordHash = await bcrypt.hash('DemoPass!2026', 4);
    mockOwners.byEmail.set(DEMO_EMAIL, {
      id: 1,
      tenant_id: 1,
      name: 'Portfolio Demo',
      email: DEMO_EMAIL,
      password_hash: passwordHash,
      phone: null,
      active: true,
      role: 'ADMIN',
    });
    mockOwners.byEmail.set(FRIEND_EMAIL, {
      id: 2,
      tenant_id: 2,
      name: 'Friend PG Owner',
      email: FRIEND_EMAIL,
      password_hash: passwordHash,
      phone: null,
      active: true,
      role: 'ADMIN',
    });

    const testEnv = buildEnv({
      NODE_ENV: 'development',
      VITEST: '1',
      DEMO_ACCOUNT_EMAIL: DEMO_EMAIL,
    });
    app = createApp(testEnv);
  });

  it('allows the demo account to browse read-only CRM data, preview CSV imports, and log out', async () => {
    const { agent, csrfToken } = await loginWithCsrf(app, DEMO_EMAIL, 'DemoPass!2026');

    expect((await agent.get('/api/auth/me')).status).toBe(200);
    expect((await agent.get('/api/properties')).status).toBe(200);
    expect((await agent.get('/api/residents')).status).toBe(200);
    expect((await agent.get('/api/payments')).status).toBe(200);
    expect((await agent.get('/api/dashboard')).status).toBe(200);
    expect((await agent.get('/api/branding')).status).toBe(200);

    // Special read-only POST endpoint: CSV preview must remain usable
    const previewRes = await agent
      .post('/api/properties/import-csv/preview')
      .set('X-XSRF-TOKEN', csrfToken)
      .send({
        csvContent:
          'propertyName,city,address,floorName,floorNumber,roomNumber,sharingCapacity,baseRent,amenities\n' +
          'Demo PG,Bengaluru,HSR,First,1,101,2,10000,AC',
      });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.validRows).toBe(1);

    // Logout must remain usable
    const logoutRes = await agent.post('/api/auth/logout').set('X-XSRF-TOKEN', csrfToken);
    expect(logoutRes.status).toBe(200);
    expect(mockOwners.mutationCalls).toBe(0);
  });

  it('blocks the demo account from mutating any CRM records or privileged account settings with consistent 403', async () => {
    const { agent, csrfToken } = await loginWithCsrf(app, DEMO_EMAIL, 'DemoPass!2026');

    const blockedMutations: Array<{ method: 'post' | 'put' | 'patch' | 'delete'; url: string; body?: object }> = [
      // Residents
      { method: 'post', url: '/api/residents', body: { fullName: 'New Resident', mobile: '9999999999' } },
      { method: 'put', url: '/api/residents/1', body: { fullName: 'Edited', mobile: '9999999999' } },
      // Properties, floors, rooms, beds, CSV commit, room change
      { method: 'post', url: '/api/properties', body: { name: 'New PG' } },
      { method: 'post', url: '/api/properties/quick-setup', body: {} },
      { method: 'put', url: '/api/properties/1', body: { name: 'Edited PG' } },
      { method: 'post', url: '/api/properties/1/floors', body: {} },
      { method: 'post', url: '/api/floors/1/duplicate', body: {} },
      { method: 'post', url: '/api/floors/1/rooms', body: {} },
      { method: 'post', url: '/api/floors/1/rooms/bulk', body: {} },
      { method: 'patch', url: '/api/rooms/1/capacity', body: { sharingCapacity: 3 } },
      { method: 'post', url: '/api/rooms/1/duplicate', body: {} },
      { method: 'post', url: '/api/rooms/1/beds', body: {} },
      { method: 'patch', url: '/api/beds/1/status', body: { status: 'BLOCKED' } },
      { method: 'post', url: '/api/properties/import-csv/commit', body: { csvContent: '' } },
      { method: 'post', url: '/api/ops/change-room', body: {} },
      // Stays & Bookings
      { method: 'post', url: '/api/stays/move-in', body: {} },
      { method: 'post', url: '/api/stays/1/notice', body: {} },
      { method: 'post', url: '/api/stays/1/move-out', body: {} },
      { method: 'post', url: '/api/bookings', body: {} },
      { method: 'put', url: '/api/bookings/1', body: {} },
      { method: 'post', url: '/api/bookings/1/confirm', body: {} },
      { method: 'post', url: '/api/bookings/1/reschedule', body: {} },
      { method: 'post', url: '/api/bookings/1/extend-hold', body: {} },
      { method: 'post', url: '/api/bookings/1/change-bed', body: {} },
      { method: 'post', url: '/api/bookings/1/cancel', body: {} },
      { method: 'post', url: '/api/bookings/1/no-show', body: {} },
      { method: 'post', url: '/api/bookings/run-expiry-check', body: {} },
      // Invoices, Payments, Deposits, Electricity, Expenses, Maintenance
      { method: 'post', url: '/api/invoices/generate', body: {} },
      { method: 'post', url: '/api/invoices/1/charges', body: {} },
      { method: 'post', url: '/api/invoices/1/issue', body: {} },
      { method: 'post', url: '/api/invoices/1/void', body: {} },
      { method: 'post', url: '/api/payments', body: {} },
      { method: 'post', url: '/api/payments/1/reverse', body: { reason: 'test' } },
      { method: 'post', url: '/api/deposits/transactions', body: {} },
      { method: 'post', url: '/api/electricity', body: {} },
      { method: 'post', url: '/api/expenses', body: {} },
      { method: 'post', url: '/api/expenses/1/adjust', body: {} },
      { method: 'post', url: '/api/maintenance', body: {} },
      { method: 'patch', url: '/api/maintenance/1/status', body: {} },
      // Privileged account & branding mutations
      { method: 'post', url: '/api/auth/change-password', body: {} },
      { method: 'post', url: '/api/auth/team', body: {} },
      { method: 'put', url: '/api/branding', body: {} },
      { method: 'delete', url: '/api/branding/logo' },
      { method: 'post', url: '/api/branding/reset', body: {} },
    ];

    for (const tc of blockedMutations) {
      const req = agent[tc.method](tc.url).set('X-XSRF-TOKEN', csrfToken);
      const res = tc.body ? await req.send(tc.body) : await req;
      expect(res.status, `${tc.method.toUpperCase()} ${tc.url} should be 403`).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
      expect(res.body.message).toMatch(/disabled on the shared portfolio demo account/i);
    }

    expect(mockOwners.mutationCalls).toBe(0);
  });

  it('blocks the demo account from uploading resident KYC documents and brand logos', async () => {
    const { agent, csrfToken } = await loginWithCsrf(app, DEMO_EMAIL, 'DemoPass!2026');

    const docRes = await agent
      .post('/api/residents/1/documents')
      .set('X-XSRF-TOKEN', csrfToken)
      .field('docType', 'ID_PROOF')
      .attach('file', Buffer.from('%PDF-1.4\n%%EOF\n'), {
        filename: 'id.pdf',
        contentType: 'application/pdf',
      });
    expect(docRes.status).toBe(403);
    expect(docRes.body.code).toBe('FORBIDDEN');

    const logoRes = await agent
      .post('/api/branding/logo')
      .set('X-XSRF-TOKEN', csrfToken)
      .attach('logo', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), {
        filename: 'logo.png',
        contentType: 'image/png',
      });
    expect(logoRes.status).toBe(403);
    expect(logoRes.body.code).toBe('FORBIDDEN');
    expect(mockOwners.mutationCalls).toBe(0);
  });

  it('allows a separate normal tenant (friend PG account) to perform permitted mutations unaffected by demo restrictions', async () => {
    const { agent, csrfToken } = await loginWithCsrf(app, FRIEND_EMAIL, 'DemoPass!2026');

    const createRes = await agent
      .post('/api/residents')
      .set('X-XSRF-TOKEN', csrfToken)
      .send({ fullName: 'Real Resident', mobile: '9876543210' });
    expect(createRes.status).toBe(200);
    expect(mockOwners.mutationCalls).toBeGreaterThan(0);

    const brandingRes = await agent
      .put('/api/branding')
      .set('X-XSRF-TOKEN', csrfToken)
      .send({
        brandName: 'Friend PG',
        themeMode: 'light',
        primaryColor: '#2563EB',
        secondaryColor: '#0F766E',
        accentColor: '#F59E0B',
        backgroundColor: '#FAF7F2',
        surfaceColor: '#FFFFFF',
        textColor: '#0F172A',
        mutedColor: '#64748B',
        borderColor: '#E2E8E9',
        sidebarBackground: '#F0F8F9',
        sidebarText: '#16444D',
      });
    expect(brandingRes.status).toBe(200);
  });
});
