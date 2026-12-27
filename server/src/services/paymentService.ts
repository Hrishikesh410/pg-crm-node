import crypto from 'crypto';
import { execute, query, queryOne, withTransaction, type DbClient } from '../db/pool.js';
import { InvoiceStatus, PaymentMethod, PaymentStatus } from '../models/enums.js';
import { ApiError } from '../utils/apiError.js';
import { normalizeDateValue, todayDate } from '../utils/date.js';
import { addMoney, formatMoney, scaleMoney, subMoney } from '../utils/money.js';
import { computeRecalculatedInvoice } from './invoiceService.js';

export interface AllocationItem {
  invoiceId: number;
  amount: number;
}

export interface RecordPaymentCmd {
  residentId: number;
  paymentDate?: string | null;
  amount: number;
  paymentMethod: PaymentMethod;
  referenceNumber?: string | null;
  notes?: string | null;
  idempotencyKey?: string | null;
  allocations: AllocationItem[];
}

export interface PaymentDto {
  id: number;
  receiptNumber: string;
  residentId: number;
  residentName: string;
  paymentDate: string;
  amount: number;
  paymentMethod: PaymentMethod;
  referenceNumber: string | null;
  notes: string | null;
  status: PaymentStatus;
  reversal: boolean;
  reversedPaymentId: number | null;
  reversalReason: string | null;
  allocations: Record<string, unknown>[];
}

interface PaymentDetailRow {
  id: number;
  receipt_number: string;
  resident_id: number;
  resident_name: string;
  stay_id: number | null;
  payment_date: string;
  amount: string | number;
  payment_method: PaymentMethod;
  reference_number: string | null;
  notes: string | null;
  status: PaymentStatus;
  is_reversal: number | boolean;
  reversed_payment_id: number | null;
  reversal_reason: string | null;
}

const PAYMENT_DETAIL_SELECT = `
  SELECT p.*, r.full_name AS resident_name
  FROM payments p
  JOIN residents r ON p.resident_id = r.id
`;

const MAX_IDEMPOTENCY_KEY_LENGTH = 100;

export function scopeIdempotencyKey(tenantId: number, rawKey: string): string {
  const direct = `t:${tenantId}:k:${rawKey}`;
  if (direct.length <= MAX_IDEMPOTENCY_KEY_LENGTH) {
    return direct;
  }
  const hash = crypto.createHash('sha256').update(rawKey).digest('hex');
  return `t:${tenantId}:h:${hash}`;
}

interface MysqlErrorLike {
  code?: string;
  sqlMessage?: string;
  message?: string;
}

function isIdempotencyDuplicateError(err: unknown): boolean {
  const mysqlErr = err as MysqlErrorLike | undefined;
  if (!mysqlErr || mysqlErr.code !== 'ER_DUP_ENTRY') return false;
  const msg = `${mysqlErr.sqlMessage ?? ''} ${mysqlErr.message ?? ''}`.toLowerCase();
  return msg.includes('idempotency_key');
}

function isDeadlockError(err: unknown): boolean {
  const mysqlErr = err as MysqlErrorLike | undefined;
  return Boolean(mysqlErr && mysqlErr.code === 'ER_LOCK_DEADLOCK');
}

function normalizeAllocations(
  items: Array<{ invoiceId: number; amount: number }>
): Array<{ invoiceId: number; amount: number }> {
  const byInvoice = new Map<number, number>();
  for (const item of items) {
    const invId = Number(item.invoiceId);
    byInvoice.set(invId, addMoney(byInvoice.get(invId) ?? 0, scaleMoney(item.amount)));
  }
  return Array.from(byInvoice.entries())
    .map(([invoiceId, amount]) => ({ invoiceId, amount }))
    .sort((a, b) => a.invoiceId - b.invoiceId);
}

function assertIdempotentPayloadMatches(
  existing: PaymentDto,
  cmd: RecordPaymentCmd,
  expectedPaymentDate: string
): void {
  const existingAllocs = normalizeAllocations(
    existing.allocations.map((a) => ({
      invoiceId: Number(a.invoiceId),
      amount: Number(a.allocatedAmount),
    }))
  );
  const incomingAllocs = normalizeAllocations(cmd.allocations);

  const sameAllocations =
    existingAllocs.length === incomingAllocs.length &&
    existingAllocs.every(
      (a, idx) =>
        a.invoiceId === incomingAllocs[idx].invoiceId &&
        a.amount === incomingAllocs[idx].amount
    );

  const samePayload =
    existing.residentId === Number(cmd.residentId) &&
    scaleMoney(existing.amount) === scaleMoney(cmd.amount) &&
    existing.paymentMethod === cmd.paymentMethod &&
    existing.paymentDate === normalizeDateValue(expectedPaymentDate) &&
    (existing.referenceNumber ?? null) === (cmd.referenceNumber ?? null) &&
    (existing.notes ?? null) === (cmd.notes ?? null) &&
    sameAllocations;

  if (!samePayload) {
    throw ApiError.conflict(
      'Idempotency key has already been used with a different payment payload.'
    );
  }
}

async function findExistingIdempotentPayment(
  tenantId: number,
  rawKey: string,
  conn?: DbClient
): Promise<PaymentDetailRow | null> {
  const scopedKey = scopeIdempotencyKey(tenantId, rawKey);
  if (rawKey.length <= MAX_IDEMPOTENCY_KEY_LENGTH) {
    return queryOne<PaymentDetailRow>(
      `${PAYMENT_DETAIL_SELECT}
       WHERE r.owner_id = ? AND p.idempotency_key IN (?, ?)
       LIMIT 1`,
      [tenantId, scopedKey, rawKey],
      conn
    );
  }
  return queryOne<PaymentDetailRow>(
    `${PAYMENT_DETAIL_SELECT}
     WHERE r.owner_id = ? AND p.idempotency_key = ?
     LIMIT 1`,
    [tenantId, scopedKey],
    conn
  );
}

async function toPaymentDto(p: PaymentDetailRow, conn?: DbClient): Promise<PaymentDto> {
  const allocs = await query<{
    invoice_id: number;
    invoice_number: string;
    billing_month: string;
    allocated_amount: string | number;
  }>(
    `SELECT pa.invoice_id, i.invoice_number, i.billing_month, pa.allocated_amount
     FROM payment_allocations pa
     JOIN invoices i ON pa.invoice_id = i.id
     WHERE pa.payment_id = ?
     ORDER BY pa.id ASC`,
    [p.id],
    conn
  );

  return {
    id: Number(p.id),
    receiptNumber: p.receipt_number,
    residentId: Number(p.resident_id),
    residentName: p.resident_name,
    paymentDate: normalizeDateValue(p.payment_date)!,
    amount: scaleMoney(p.amount),
    paymentMethod: p.payment_method,
    referenceNumber: p.reference_number ?? null,
    notes: p.notes ?? null,
    status: p.status,
    reversal: Boolean(p.is_reversal),
    reversedPaymentId: p.reversed_payment_id !== null ? Number(p.reversed_payment_id) : null,
    reversalReason: p.reversal_reason ?? null,
    allocations: allocs.map((a) => ({
      invoiceId: Number(a.invoice_id),
      invoiceNumber: a.invoice_number,
      billingMonth: a.billing_month,
      allocatedAmount: scaleMoney(a.allocated_amount),
    })),
  };
}

export async function listPayments(
  tenantId: number,
  residentId: number | null
): Promise<PaymentDto[]> {
  const rows = await query<PaymentDetailRow>(
    `${PAYMENT_DETAIL_SELECT}
     WHERE r.owner_id = ? AND (? IS NULL OR p.resident_id = ?)
     ORDER BY p.payment_date DESC, p.id DESC`,
    [tenantId, residentId, residentId]
  );
  return Promise.all(rows.map((r) => toPaymentDto(r)));
}

export async function recordPayment(
  tenantId: number,
  cmd: RecordPaymentCmd
): Promise<PaymentDto> {
  const rawIdempKey = cmd.idempotencyKey?.trim() || null;
  const scopedIdempKey = rawIdempKey ? scopeIdempotencyKey(tenantId, rawIdempKey) : null;
  const today = todayDate();
  const paymentDate = cmd.paymentDate || today;

  const resolveExistingIdempotent = async (conn?: DbClient): Promise<PaymentDto | null> => {
    if (!rawIdempKey) return null;
    const existing = await findExistingIdempotentPayment(tenantId, rawIdempKey, conn);
    if (!existing) return null;
    const existingDto = await toPaymentDto(existing, conn);
    assertIdempotentPayloadMatches(existingDto, cmd, paymentDate);
    return existingDto;
  };

  try {
    return await withTransaction(async (conn) => {
      const existing = await resolveExistingIdempotent(conn);
      if (existing) {
        return existing;
      }

      const resident = await queryOne<{ id: number }>(
        'SELECT id FROM residents WHERE id = ? AND owner_id = ?',
        [cmd.residentId, tenantId],
        conn
      );
      if (!resident) throw ApiError.notFound('Resident not found');

      const totalAmt = scaleMoney(cmd.amount);
      if (totalAmt <= 0) {
        throw ApiError.badRequest('Payment amount must be greater than zero.');
      }
      if (!cmd.allocations || cmd.allocations.length === 0) {
        throw ApiError.badRequest('At least one invoice allocation is required.');
      }

      let allocatedSum = 0;
      for (const item of cmd.allocations) {
        const a = scaleMoney(item.amount);
        if (a <= 0) throw ApiError.badRequest('Allocation amount must be positive.');
        allocatedSum = addMoney(allocatedSum, a);
      }
      if (allocatedSum !== totalAmt) {
        throw ApiError.badRequest(
          `Sum of allocations (₹${formatMoney(allocatedSum)}) must equal payment amount (₹${formatMoney(totalAmt)}).`
        );
      }

      const receiptNo = `RCP-${today.replace(/-/g, '')}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

      // Lock target invoices in deterministic ID order to serialize concurrent payments
      type InvoiceRow = {
        id: number;
        invoice_number: string;
        resident_id: number;
        stay_id: number;
        rent_amount: string | number;
        electricity_amount: string | number;
        other_charges: string | number;
        paid_amount: string | number;
        balance_due: string | number;
        status: InvoiceStatus;
        due_date: string;
      };

      const uniqueInvoiceIds = Array.from(
        new Set(cmd.allocations.map((a) => Number(a.invoiceId)))
      ).sort((a, b) => a - b);

      const lockedInvoices = new Map<number, InvoiceRow>();
      for (const invoiceId of uniqueInvoiceIds) {
        const inv = await queryOne<InvoiceRow>(
          `SELECT i.*
           FROM invoices i
           JOIN properties pr ON i.property_id = pr.id
           WHERE i.id = ? AND pr.owner_id = ?
           FOR UPDATE`,
          [invoiceId, tenantId],
          conn
        );
        if (!inv) throw ApiError.notFound(`Invoice not found: ${invoiceId}`);
        lockedInvoices.set(invoiceId, inv);
      }

      // Validate & collect invoices
      let stayRef: number | null = null;
      const invUpdates: Array<{
        invoiceId: number;
        allocAmt: number;
        newPaid: number;
        totalAmount: number;
        balanceDue: number;
        status: InvoiceStatus;
      }> = [];

      for (const item of cmd.allocations) {
        const inv = lockedInvoices.get(Number(item.invoiceId));
        if (!inv) throw ApiError.notFound(`Invoice not found: ${item.invoiceId}`);
        if (Number(inv.resident_id) !== Number(resident.id)) {
          throw ApiError.badRequest(
            `Invoice ${inv.invoice_number} does not belong to this resident.`
          );
        }
        if (inv.status === InvoiceStatus.VOID) {
          throw ApiError.badRequest('Cannot allocate payment to a VOID invoice.');
        }

        const allocAmt = scaleMoney(item.amount);
        const balanceDue = scaleMoney(inv.balance_due);
        if (allocAmt > balanceDue) {
          throw ApiError.badRequest(
            `Allocation ₹${formatMoney(allocAmt)} exceeds invoice balance due ₹${formatMoney(balanceDue)}.`
          );
        }

        if (stayRef === null) stayRef = Number(inv.stay_id);

        const newPaid = addMoney(inv.paid_amount, allocAmt);
        const calc = computeRecalculatedInvoice({
          rentAmount: scaleMoney(inv.rent_amount),
          electricityAmount: scaleMoney(inv.electricity_amount),
          otherCharges: scaleMoney(inv.other_charges),
          paidAmount: newPaid,
          status: inv.status,
          dueDate: normalizeDateValue(inv.due_date),
        });

        invUpdates.push({
          invoiceId: Number(inv.id),
          allocAmt,
          newPaid,
          totalAmount: calc.totalAmount,
          balanceDue: calc.balanceDue,
          status: calc.status,
        });
      }

      const payRes = await execute(
        `INSERT INTO payments (
           receipt_number, resident_id, stay_id, payment_date, amount,
           payment_method, reference_number, notes, status, is_reversal, idempotency_key
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, FALSE, ?)`,
        [
          receiptNo,
          resident.id,
          stayRef,
          paymentDate,
          totalAmt,
          cmd.paymentMethod,
          cmd.referenceNumber ?? null,
          cmd.notes ?? null,
          PaymentStatus.COMPLETED,
          scopedIdempKey,
        ],
        conn
      );
      const paymentId = payRes.insertId;

      for (const u of invUpdates) {
        await execute(
          'UPDATE invoices SET paid_amount = ?, total_amount = ?, balance_due = ?, status = ? WHERE id = ?',
          [u.newPaid, u.totalAmount, u.balanceDue, u.status, u.invoiceId],
          conn
        );
        await execute(
          'INSERT INTO payment_allocations (payment_id, invoice_id, allocated_amount) VALUES (?, ?, ?)',
          [paymentId, u.invoiceId, u.allocAmt],
          conn
        );
      }

      const created = await queryOne<PaymentDetailRow>(
        `${PAYMENT_DETAIL_SELECT} WHERE p.id = ? AND r.owner_id = ?`,
        [paymentId, tenantId],
        conn
      );
      return toPaymentDto(created!, conn);
    });
  } catch (err) {
    if (
      rawIdempKey &&
      (isIdempotencyDuplicateError(err) ||
        isDeadlockError(err) ||
        (err instanceof ApiError && err.status === 400))
    ) {
      const existingAfterRace = await resolveExistingIdempotent();
      if (existingAfterRace) {
        return existingAfterRace;
      }
      if (isIdempotencyDuplicateError(err)) {
        throw ApiError.conflict('Duplicate payment idempotency key.');
      }
    }
    throw err;
  }
}

export async function reversePayment(paymentId: number, reason: string): Promise<PaymentDto> {
  if (!reason || !reason.trim()) {
    throw ApiError.badRequest('A mandatory reason is required to reverse a payment.');
  }

  return withTransaction(async (conn) => {
    const original = await queryOne<PaymentDetailRow>(
      `${PAYMENT_DETAIL_SELECT} WHERE p.id = ?`,
      [paymentId],
      conn
    );
    if (!original) throw ApiError.notFound('Payment not found');
    if (Boolean(original.is_reversal)) {
      throw ApiError.badRequest('Cannot reverse a reversal entry.');
    }
    if (original.status === PaymentStatus.REVERSED) {
      throw ApiError.conflict('This payment has already been reversed.');
    }

    await execute('UPDATE payments SET status = ? WHERE id = ?', [PaymentStatus.REVERSED, paymentId], conn);

    const revRes = await execute(
      `INSERT INTO payments (
         receipt_number, resident_id, stay_id, payment_date, amount,
         payment_method, reference_number, notes, status, is_reversal,
         reversed_payment_id, reversal_reason
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?, ?)`,
      [
        `REV-${original.receipt_number}`,
        original.resident_id,
        original.stay_id,
        todayDate(),
        -scaleMoney(original.amount),
        original.payment_method,
        original.reference_number ?? null,
        `Reversal of ${original.receipt_number}`,
        PaymentStatus.COMPLETED,
        original.id,
        reason.trim(),
      ],
      conn
    );
    const reversalId = revRes.insertId;

    const origAllocs = await query<{ invoice_id: number; allocated_amount: string | number }>(
      'SELECT invoice_id, allocated_amount FROM payment_allocations WHERE payment_id = ?',
      [original.id],
      conn
    );

    for (const oa of origAllocs) {
      const inv = await queryOne<{
        id: number;
        rent_amount: string | number;
        electricity_amount: string | number;
        other_charges: string | number;
        paid_amount: string | number;
        status: InvoiceStatus;
        due_date: string;
      }>('SELECT * FROM invoices WHERE id = ?', [oa.invoice_id], conn);
      if (inv) {
        let newPaid = subMoney(inv.paid_amount, oa.allocated_amount);
        if (newPaid < 0) newPaid = 0;
        const calc = computeRecalculatedInvoice({
          rentAmount: scaleMoney(inv.rent_amount),
          electricityAmount: scaleMoney(inv.electricity_amount),
          otherCharges: scaleMoney(inv.other_charges),
          paidAmount: newPaid,
          status: inv.status,
          dueDate: normalizeDateValue(inv.due_date),
        });
        await execute(
          'UPDATE invoices SET paid_amount = ?, total_amount = ?, balance_due = ?, status = ? WHERE id = ?',
          [newPaid, calc.totalAmount, calc.balanceDue, calc.status, inv.id],
          conn
        );
      }

      await execute(
        'INSERT INTO payment_allocations (payment_id, invoice_id, allocated_amount) VALUES (?, ?, ?)',
        [reversalId, oa.invoice_id, -scaleMoney(oa.allocated_amount)],
        conn
      );
    }

    const created = await queryOne<PaymentDetailRow>(
      `${PAYMENT_DETAIL_SELECT} WHERE p.id = ?`,
      [reversalId],
      conn
    );
    return toPaymentDto(created!, conn);
  });
}
