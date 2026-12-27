import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Request, Response } from 'express';
import { InvoiceStatus, PaymentMethod, PaymentStatus } from '../models/enums.js';
import { ApiError } from '../utils/apiError.js';

interface MockProperty {
  id: number;
  owner_id: number;
}

interface MockResident {
  id: number;
  owner_id: number;
  full_name: string;
}

interface MockInvoice {
  id: number;
  invoice_number: string;
  resident_id: number;
  property_id: number;
  stay_id: number;
  billing_month: string;
  rent_amount: number;
  electricity_amount: number;
  other_charges: number;
  total_amount: number;
  paid_amount: number;
  balance_due: number;
  status: InvoiceStatus;
  due_date: string;
}

interface MockPayment {
  id: number;
  receipt_number: string;
  resident_id: number;
  stay_id: number | null;
  payment_date: string;
  amount: number;
  payment_method: PaymentMethod;
  reference_number: string | null;
  notes: string | null;
  status: PaymentStatus;
  is_reversal: boolean;
  reversed_payment_id: number | null;
  reversal_reason: string | null;
  idempotency_key: string | null;
}

interface MockAllocation {
  id: number;
  payment_id: number;
  invoice_id: number;
  allocated_amount: number;
}

interface DbSnapshot {
  properties: MockProperty[];
  residents: MockResident[];
  invoices: MockInvoice[];
  payments: MockPayment[];
  allocations: MockAllocation[];
  nextPaymentId: number;
  nextAllocationId: number;
}

const mockDb = vi.hoisted(() => {
  const state: DbSnapshot = {
    properties: [],
    residents: [],
    invoices: [],
    payments: [],
    allocations: [],
    nextPaymentId: 1,
    nextAllocationId: 1,
  };

  // Optional async hook to force realistic interleaving in concurrency tests
  let beforeInsertPaymentHook: (() => Promise<void>) | null = null;
  // Simple per-invoice async lock queue to emulate InnoDB SELECT ... FOR UPDATE
  const invoiceLocks = new Map<number, Promise<void>>();
  const activeTxLocks = new WeakMap<object, Array<() => void>>();

  function cloneState(): DbSnapshot {
    return {
      properties: state.properties.map((p) => ({ ...p })),
      residents: state.residents.map((r) => ({ ...r })),
      invoices: state.invoices.map((i) => ({ ...i })),
      payments: state.payments.map((p) => ({ ...p })),
      allocations: state.allocations.map((a) => ({ ...a })),
      nextPaymentId: state.nextPaymentId,
      nextAllocationId: state.nextAllocationId,
    };
  }

  function reset(): void {
    state.properties = [
      { id: 10, owner_id: 1 },
      { id: 20, owner_id: 2 },
    ];
    state.residents = [
      { id: 101, owner_id: 1, full_name: 'Alice Tenant A' },
      { id: 102, owner_id: 1, full_name: 'Aaron Tenant A' },
      { id: 201, owner_id: 2, full_name: 'Bob Tenant B' },
    ];
    state.invoices = [
      {
        id: 1001,
        invoice_number: 'INV-A-001',
        resident_id: 101,
        property_id: 10,
        stay_id: 501,
        billing_month: '2026-04',
        rent_amount: 10000,
        electricity_amount: 0,
        other_charges: 0,
        total_amount: 10000,
        paid_amount: 0,
        balance_due: 10000,
        status: InvoiceStatus.ISSUED,
        due_date: '2099-04-10',
      },
      {
        id: 1002,
        invoice_number: 'INV-A-002',
        resident_id: 102,
        property_id: 10,
        stay_id: 502,
        billing_month: '2026-04',
        rent_amount: 8000,
        electricity_amount: 0,
        other_charges: 0,
        total_amount: 8000,
        paid_amount: 0,
        balance_due: 8000,
        status: InvoiceStatus.ISSUED,
        due_date: '2099-04-10',
      },
      {
        id: 2001,
        invoice_number: 'INV-B-001',
        resident_id: 201,
        property_id: 20,
        stay_id: 601,
        billing_month: '2026-04',
        rent_amount: 12000,
        electricity_amount: 0,
        other_charges: 0,
        total_amount: 12000,
        paid_amount: 0,
        balance_due: 12000,
        status: InvoiceStatus.ISSUED,
        due_date: '2099-04-10',
      },
    ];
    state.payments = [];
    state.allocations = [];
    state.nextPaymentId = 1;
    state.nextAllocationId = 1;
    beforeInsertPaymentHook = null;
    invoiceLocks.clear();
  }

  async function acquireInvoiceLock(invoiceId: number, conn?: object): Promise<void> {
    if (!conn) return;
    while (invoiceLocks.has(invoiceId)) {
      await invoiceLocks.get(invoiceId);
    }
    let release!: () => void;
    const p = new Promise<void>((resolve) => {
      release = () => {
        if (invoiceLocks.get(invoiceId) === p) {
          invoiceLocks.delete(invoiceId);
        }
        resolve();
      };
    });
    invoiceLocks.set(invoiceId, p);
    const list = activeTxLocks.get(conn) ?? [];
    list.push(release);
    activeTxLocks.set(conn, list);
  }

  function releaseTxLocks(conn: object): void {
    const list = activeTxLocks.get(conn);
    if (list) {
      for (const rel of list) rel();
      activeTxLocks.delete(conn);
    }
  }

  function normalizeSql(sql: string): string {
    return sql.replace(/\s+/g, ' ').trim();
  }

  async function runQuery(sql: string, params: unknown[] = [], conn?: object): Promise<unknown[]> {
    const norm = normalizeSql(sql);

    // tenantGuard: resident ownership
    if (norm === 'SELECT id FROM residents WHERE id = ? AND owner_id = ?') {
      const [id, ownerId] = params as [number, number];
      const row = state.residents.find((r) => r.id === Number(id) && r.owner_id === Number(ownerId));
      return row ? [{ id: row.id }] : [];
    }

    // tenantGuard: invoice ownership
    if (
      norm ===
      'SELECT i.id FROM invoices i JOIN properties p ON i.property_id = p.id WHERE i.id = ? AND p.owner_id = ?'
    ) {
      const [invoiceId, ownerId] = params as [number, number];
      const inv = state.invoices.find((i) => i.id === Number(invoiceId));
      if (!inv) return [];
      const prop = state.properties.find((p) => p.id === inv.property_id && p.owner_id === Number(ownerId));
      return prop ? [{ id: inv.id }] : [];
    }

    // Idempotency lookup (IN (?, ?) with r.owner_id = ?)
    if (
      norm.includes('FROM payments p JOIN residents r ON p.resident_id = r.id') &&
      norm.includes('WHERE r.owner_id = ? AND p.idempotency_key IN (?, ?)')
    ) {
      const [ownerId, k1, k2] = params as [number, string, string];
      const found = state.payments.find((p) => {
        if (p.idempotency_key !== k1 && p.idempotency_key !== k2) return false;
        const r = state.residents.find((res) => res.id === p.resident_id);
        return r?.owner_id === Number(ownerId);
      });
      if (!found) return [];
      const resident = state.residents.find((r) => r.id === found.resident_id)!;
      return [{ ...found, resident_name: resident.full_name }];
    }

    // Idempotency lookup (single key with r.owner_id = ?)
    if (
      norm.includes('FROM payments p JOIN residents r ON p.resident_id = r.id') &&
      norm.includes('WHERE r.owner_id = ? AND p.idempotency_key = ?')
    ) {
      const [ownerId, k1] = params as [number, string];
      const found = state.payments.find((p) => {
        if (p.idempotency_key !== k1) return false;
        const r = state.residents.find((res) => res.id === p.resident_id);
        return r?.owner_id === Number(ownerId);
      });
      if (!found) return [];
      const resident = state.residents.find((r) => r.id === found.resident_id)!;
      return [{ ...found, resident_name: resident.full_name }];
    }

    // Created payment lookup with r.owner_id = ?
    if (
      norm.includes('FROM payments p JOIN residents r ON p.resident_id = r.id') &&
      norm.includes('WHERE p.id = ? AND r.owner_id = ?')
    ) {
      const [paymentId, ownerId] = params as [number, number];
      const found = state.payments.find((p) => p.id === Number(paymentId));
      if (!found) return [];
      const resident = state.residents.find(
        (r) => r.id === found.resident_id && r.owner_id === Number(ownerId)
      );
      if (!resident) return [];
      return [{ ...found, resident_name: resident.full_name }];
    }

    // Payment allocations lookup
    if (norm.includes('FROM payment_allocations pa JOIN invoices i ON pa.invoice_id = i.id')) {
      const [paymentId] = params as [number];
      return state.allocations
        .filter((a) => a.payment_id === Number(paymentId))
        .sort((a, b) => a.id - b.id)
        .map((a) => {
          const inv = state.invoices.find((i) => i.id === a.invoice_id)!;
          return {
            invoice_id: a.invoice_id,
            invoice_number: inv.invoice_number,
            billing_month: inv.billing_month,
            allocated_amount: a.allocated_amount,
          };
        });
    }

    // Invoice lookup with FOR UPDATE and owner check
    if (
      norm ===
      'SELECT i.* FROM invoices i JOIN properties pr ON i.property_id = pr.id WHERE i.id = ? AND pr.owner_id = ? FOR UPDATE'
    ) {
      const [invoiceId, ownerId] = params as [number, number];
      await acquireInvoiceLock(Number(invoiceId), conn);
      const inv = state.invoices.find((i) => i.id === Number(invoiceId));
      if (!inv) return [];
      const prop = state.properties.find((p) => p.id === inv.property_id && p.owner_id === Number(ownerId));
      return prop ? [{ ...inv }] : [];
    }

    throw new Error(`Unhandled mock query SQL: ${norm}`);
  }

  async function runExecute(sql: string, params: unknown[] = []): Promise<{ insertId: number }> {
    const norm = normalizeSql(sql);

    if (norm.startsWith('INSERT INTO payments (')) {
      if (beforeInsertPaymentHook) {
        await beforeInsertPaymentHook();
      }
      const [
        receipt_number,
        resident_id,
        stay_id,
        payment_date,
        amount,
        payment_method,
        reference_number,
        notes,
        status,
        idempotency_key,
      ] = params as [
        string,
        number,
        number | null,
        string,
        number,
        PaymentMethod,
        string | null,
        string | null,
        PaymentStatus,
        string | null,
      ];

      // Enforce VARCHAR(100) UNIQUE on idempotency_key just like MySQL
      if (idempotency_key !== null) {
        if (idempotency_key.length > 100) {
          throw Object.assign(new Error('Data too long for column idempotency_key'), {
            code: 'ER_DATA_TOO_LONG',
          });
        }
        const dup = state.payments.find((p) => p.idempotency_key === idempotency_key);
        if (dup) {
          throw Object.assign(
            new Error(`Duplicate entry '${idempotency_key}' for key 'payments.idempotency_key'`),
            {
              code: 'ER_DUP_ENTRY',
              sqlMessage: `Duplicate entry '${idempotency_key}' for key 'payments.idempotency_key'`,
            }
          );
        }
      }

      const id = state.nextPaymentId++;
      state.payments.push({
        id,
        receipt_number,
        resident_id: Number(resident_id),
        stay_id: stay_id !== null ? Number(stay_id) : null,
        payment_date,
        amount: Number(amount),
        payment_method,
        reference_number,
        notes,
        status,
        is_reversal: false,
        reversed_payment_id: null,
        reversal_reason: null,
        idempotency_key,
      });
      return { insertId: id };
    }

    if (norm.startsWith('UPDATE invoices SET paid_amount = ?')) {
      const [paid_amount, total_amount, balance_due, status, invoiceId] = params as [
        number,
        number,
        number,
        InvoiceStatus,
        number,
      ];
      const inv = state.invoices.find((i) => i.id === Number(invoiceId));
      if (inv) {
        inv.paid_amount = Number(paid_amount);
        inv.total_amount = Number(total_amount);
        inv.balance_due = Number(balance_due);
        inv.status = status;
      }
      return { insertId: 0 };
    }

    if (norm.startsWith('INSERT INTO payment_allocations (')) {
      const [payment_id, invoice_id, allocated_amount] = params as [number, number, number];
      const id = state.nextAllocationId++;
      state.allocations.push({
        id,
        payment_id: Number(payment_id),
        invoice_id: Number(invoice_id),
        allocated_amount: Number(allocated_amount),
      });
      return { insertId: id };
    }

    throw new Error(`Unhandled mock execute SQL: ${norm}`);
  }

  async function withTransaction<T>(fn: (conn: unknown) => Promise<T>): Promise<T> {
    const conn = {};
    const snapshot = cloneState();
    try {
      return await fn(conn);
    } catch (err) {
      void snapshot;
      throw err;
    } finally {
      releaseTxLocks(conn);
    }
  }

  return {
    state,
    reset,
    runQuery,
    runExecute,
    withTransaction,
    setBeforeInsertPaymentHook(hook: (() => Promise<void>) | null) {
      beforeInsertPaymentHook = hook;
    },
  };
});

vi.mock('../db/pool.js', () => ({
  query: vi.fn((sql: string, params?: unknown[], conn?: object) =>
    mockDb.runQuery(sql, params, conn)
  ),
  queryOne: vi.fn(async (sql: string, params?: unknown[], conn?: object) => {
    const rows = await mockDb.runQuery(sql, params, conn);
    return rows.length > 0 ? rows[0] : null;
  }),
  execute: vi.fn((sql: string, params?: unknown[]) => mockDb.runExecute(sql, params)),
  withTransaction: vi.fn((fn: (conn: unknown) => Promise<unknown>) => mockDb.withTransaction(fn)),
}));

import { recordPayment, scopeIdempotencyKey } from './paymentService.js';
import * as paymentController from '../controllers/paymentController.js';

describe('Cross-tenant payment idempotency security fix', () => {
  const TENANT_A = 1;
  const TENANT_B = 2;

  beforeEach(() => {
    mockDb.reset();
  });

  it('Tenant A creates a payment and retrying the same request returns the original result without duplicating', async () => {
    const cmd = {
      residentId: 101,
      paymentDate: '2026-04-05',
      amount: 5000,
      paymentMethod: PaymentMethod.UPI,
      referenceNumber: 'UTR-A-100',
      notes: 'April partial rent',
      idempotencyKey: 'shared-idem-key-001',
      allocations: [{ invoiceId: 1001, amount: 5000 }],
    };

    const first = await recordPayment(TENANT_A, cmd);
    expect(first.residentId).toBe(101);
    expect(first.residentName).toBe('Alice Tenant A');
    expect(first.amount).toBe(5000);
    expect(mockDb.state.payments).toHaveLength(1);
    expect(mockDb.state.invoices.find((i) => i.id === 1001)?.paid_amount).toBe(5000);
    expect(mockDb.state.invoices.find((i) => i.id === 1001)?.balance_due).toBe(5000);

    // Retry with identical payload
    const retry = await recordPayment(TENANT_A, { ...cmd });
    expect(retry).toEqual(first);
    expect(mockDb.state.payments).toHaveLength(1);
    expect(mockDb.state.invoices.find((i) => i.id === 1001)?.paid_amount).toBe(5000);
    expect(mockDb.state.invoices.find((i) => i.id === 1001)?.balance_due).toBe(5000);
  });

  it('Tenant B using the same idempotency key with its own valid resident never receives Tenant A payment details', async () => {
    const sharedKey = 'PAY-SAME-KEY-999';

    const tenantAPayment = await recordPayment(TENANT_A, {
      residentId: 101,
      paymentDate: '2026-04-05',
      amount: 4000,
      paymentMethod: PaymentMethod.UPI,
      referenceNumber: 'SECRET-UTR-TENANT-A',
      notes: 'Private note for Tenant A',
      idempotencyKey: sharedKey,
      allocations: [{ invoiceId: 1001, amount: 4000 }],
    });

    const tenantBPayment = await recordPayment(TENANT_B, {
      residentId: 201,
      paymentDate: '2026-04-05',
      amount: 6000,
      paymentMethod: PaymentMethod.CASH,
      referenceNumber: 'REF-TENANT-B',
      notes: 'Tenant B payment',
      idempotencyKey: sharedKey,
      allocations: [{ invoiceId: 2001, amount: 6000 }],
    });

    // Tenant B must never receive Tenant A's payment DTO or details
    expect(tenantBPayment.id).not.toBe(tenantAPayment.id);
    expect(tenantBPayment.receiptNumber).not.toBe(tenantAPayment.receiptNumber);
    expect(tenantBPayment.residentId).toBe(201);
    expect(tenantBPayment.residentName).toBe('Bob Tenant B');
    expect(tenantBPayment.amount).toBe(6000);
    expect(tenantBPayment.referenceNumber).toBe('REF-TENANT-B');
    expect(mockDb.state.payments).toHaveLength(2);
  });

  it('Tenant B never receives Tenant A payment details even when Tenant A has a legacy unscoped idempotency key in DB', async () => {
    const legacyKey = 'LEGACY-KEY-42';
    // Seed a legacy payment owned by Tenant A with raw unscoped idempotency_key
    mockDb.state.payments.push({
      id: 900,
      receipt_number: 'RCP-LEGACY-A',
      resident_id: 101,
      stay_id: 501,
      payment_date: '2026-04-01',
      amount: 3000,
      payment_method: PaymentMethod.UPI,
      reference_number: 'LEGACY-SECRET-A',
      notes: null,
      status: PaymentStatus.COMPLETED,
      is_reversal: false,
      reversed_payment_id: null,
      reversal_reason: null,
      idempotency_key: legacyKey,
    });
    mockDb.state.allocations.push({
      id: 900,
      payment_id: 900,
      invoice_id: 1001,
      allocated_amount: 3000,
    });

    // Tenant A retrying the legacy key still gets its own original payment
    const tenantARetry = await recordPayment(TENANT_A, {
      residentId: 101,
      paymentDate: '2026-04-01',
      amount: 3000,
      paymentMethod: PaymentMethod.UPI,
      referenceNumber: 'LEGACY-SECRET-A',
      idempotencyKey: legacyKey,
      allocations: [{ invoiceId: 1001, amount: 3000 }],
    });
    expect(tenantARetry.id).toBe(900);
    expect(tenantARetry.receiptNumber).toBe('RCP-LEGACY-A');

    // Tenant B using the exact same legacy key creates its own payment and never sees Tenant A's
    const tenantBPayment = await recordPayment(TENANT_B, {
      residentId: 201,
      paymentDate: '2026-04-05',
      amount: 5000,
      paymentMethod: PaymentMethod.CASH,
      idempotencyKey: legacyKey,
      allocations: [{ invoiceId: 2001, amount: 5000 }],
    });
    expect(tenantBPayment.id).not.toBe(900);
    expect(tenantBPayment.residentId).toBe(201);
    expect(tenantBPayment.residentName).toBe('Bob Tenant B');
  });

  it('reusing an existing idempotency key with a different payload returns HTTP 409 Conflict', async () => {
    const baseCmd = {
      residentId: 101,
      paymentDate: '2026-04-05',
      amount: 5000,
      paymentMethod: PaymentMethod.UPI,
      referenceNumber: 'UTR-1',
      notes: 'Note 1',
      idempotencyKey: 'key-conflict-test',
      allocations: [{ invoiceId: 1001, amount: 5000 }],
    };

    await recordPayment(TENANT_A, baseCmd);

    // Different amount
    await expect(
      recordPayment(TENANT_A, {
        ...baseCmd,
        amount: 4000,
        allocations: [{ invoiceId: 1001, amount: 4000 }],
      })
    ).rejects.toMatchObject({ status: 409, code: 'CONFLICT' });

    // Different resident (same tenant)
    await expect(
      recordPayment(TENANT_A, {
        ...baseCmd,
        residentId: 102,
        allocations: [{ invoiceId: 1002, amount: 5000 }],
      })
    ).rejects.toMatchObject({ status: 409, code: 'CONFLICT' });

    // Different payment method
    await expect(
      recordPayment(TENANT_A, {
        ...baseCmd,
        paymentMethod: PaymentMethod.CASH,
      })
    ).rejects.toMatchObject({ status: 409, code: 'CONFLICT' });

    // Different paymentDate
    await expect(
      recordPayment(TENANT_A, {
        ...baseCmd,
        paymentDate: '2026-04-06',
      })
    ).rejects.toMatchObject({ status: 409, code: 'CONFLICT' });

    // Different referenceNumber
    await expect(
      recordPayment(TENANT_A, {
        ...baseCmd,
        referenceNumber: 'UTR-DIFFERENT',
      })
    ).rejects.toMatchObject({ status: 409, code: 'CONFLICT' });

    // Only the original payment exists
    expect(mockDb.state.payments).toHaveLength(1);
  });

  it('concurrent duplicate requests for full invoice balance do not create duplicate payments', async () => {
    const cmd = {
      residentId: 101,
      paymentDate: '2026-04-05',
      amount: 10000, // full balance of invoice 1001
      paymentMethod: PaymentMethod.UPI,
      idempotencyKey: 'concurrent-full-key',
      allocations: [{ invoiceId: 1001, amount: 10000 }],
    };

    const [res1, res2] = await Promise.all([
      recordPayment(TENANT_A, cmd),
      recordPayment(TENANT_A, cmd),
    ]);

    expect(res1.id).toBe(res2.id);
    expect(res1.receiptNumber).toBe(res2.receiptNumber);
    expect(mockDb.state.payments).toHaveLength(1);
    expect(mockDb.state.allocations).toHaveLength(1);
    expect(mockDb.state.invoices.find((i) => i.id === 1001)?.paid_amount).toBe(10000);
    expect(mockDb.state.invoices.find((i) => i.id === 1001)?.balance_due).toBe(0);
  });

  it('concurrent duplicate requests for partial invoice balance handle ER_DUP_ENTRY without duplicate payments', async () => {
    const cmd = {
      residentId: 101,
      paymentDate: '2026-04-05',
      amount: 3000, // partial balance (10000 >= 2 * 3000), so second tx reaches INSERT and hits ER_DUP_ENTRY
      paymentMethod: PaymentMethod.UPI,
      idempotencyKey: 'concurrent-partial-key',
      allocations: [{ invoiceId: 1001, amount: 3000 }],
    };

    const [res1, res2] = await Promise.all([
      recordPayment(TENANT_A, cmd),
      recordPayment(TENANT_A, cmd),
    ]);

    expect(res1.id).toBe(res2.id);
    expect(res1.receiptNumber).toBe(res2.receiptNumber);
    expect(mockDb.state.payments).toHaveLength(1);
    expect(mockDb.state.allocations).toHaveLength(1);
    expect(mockDb.state.invoices.find((i) => i.id === 1001)?.paid_amount).toBe(3000);
    expect(mockDb.state.invoices.find((i) => i.id === 1001)?.balance_due).toBe(7000);
  });

  it('concurrent requests with the same key but different payloads yield one success and one 409 Conflict', async () => {
    const cmd1 = {
      residentId: 101,
      paymentDate: '2026-04-05',
      amount: 4000,
      paymentMethod: PaymentMethod.UPI,
      idempotencyKey: 'concurrent-conflict-key',
      allocations: [{ invoiceId: 1001, amount: 4000 }],
    };
    const cmd2 = {
      residentId: 102,
      paymentDate: '2026-04-05',
      amount: 5000,
      paymentMethod: PaymentMethod.CASH,
      idempotencyKey: 'concurrent-conflict-key',
      allocations: [{ invoiceId: 1002, amount: 5000 }],
    };

    // Delay first insert slightly so both transactions enter concurrently before either commits
    let insertedOnce = false;
    mockDb.setBeforeInsertPaymentHook(async () => {
      if (!insertedOnce) {
        insertedOnce = true;
        await new Promise((r) => setTimeout(r, 10));
      }
    });

    const results = await Promise.allSettled([
      recordPayment(TENANT_A, cmd1),
      recordPayment(TENANT_A, cmd2),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(ApiError);
    expect((rejected[0].reason as ApiError).status).toBe(409);
    expect(mockDb.state.payments).toHaveLength(1);
  });

  it('preserves resident and invoice ownership checks inside service and controller', async () => {
    // Service rejects cross-tenant resident
    await expect(
      recordPayment(TENANT_A, {
        residentId: 201,
        amount: 1000,
        paymentMethod: PaymentMethod.CASH,
        idempotencyKey: 'cross-tenant-resident',
        allocations: [{ invoiceId: 2001, amount: 1000 }],
      })
    ).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });

    // Controller passes authenticated tenantId into paymentService.recordPayment
    const jsonMock = vi.fn();
    const req = {
      currentOwner: { id: TENANT_B, tenant_id: TENANT_B },
      body: {
        residentId: 201,
        paymentDate: '2026-04-05',
        amount: 2500,
        paymentMethod: PaymentMethod.UPI,
        idempotencyKey: 'controller-key-1',
        allocations: [{ invoiceId: 2001, amount: 2500 }],
      },
    } as unknown as Request;
    const res = { json: jsonMock } as unknown as Response;

    await paymentController.record(req, res);
    expect(jsonMock).toHaveBeenCalledTimes(1);
    expect(jsonMock.mock.calls[0][0]).toMatchObject({
      residentId: 201,
      residentName: 'Bob Tenant B',
      amount: 2500,
    });

    // Controller rejects Tenant A attempting to pay Tenant B's resident
    const badReq = {
      currentOwner: { id: TENANT_A, tenant_id: TENANT_A },
      body: {
        residentId: 201,
        amount: 1000,
        paymentMethod: PaymentMethod.CASH,
        idempotencyKey: 'controller-key-1',
        allocations: [{ invoiceId: 2001, amount: 1000 }],
      },
    } as unknown as Request;
    await expect(paymentController.record(badReq, res)).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
  });

  it('scopes long idempotency keys within VARCHAR(100) without cross-tenant collisions', () => {
    const longKey = 'K'.repeat(120);
    const scopedA = scopeIdempotencyKey(TENANT_A, longKey);
    const scopedB = scopeIdempotencyKey(TENANT_B, longKey);
    expect(scopedA.length).toBeLessThanOrEqual(100);
    expect(scopedB.length).toBeLessThanOrEqual(100);
    expect(scopedA).not.toBe(scopedB);
  });
});
