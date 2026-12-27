import crypto from 'crypto';
import { execute, query, queryOne, withTransaction, type DbClient } from '../db/pool.js';
import { InvoiceStatus, LineItemType, StayStatus } from '../models/enums.js';
import { ApiError } from '../utils/apiError.js';
import {
  addDays,
  compareDates,
  normalizeDateValue,
  todayDate,
  yearMonthEnd,
  yearMonthStart,
} from '../utils/date.js';
import { addMoney, calculateProratedRent, scaleMoney, subMoney } from '../utils/money.js';

export interface InvoicePreviewItem {
  stayId: number;
  residentId: number;
  residentName: string;
  propertyName: string;
  roomBed: string;
  moveInDate: string;
  monthlyRent: number;
  calculatedRent: number;
  prorated: boolean;
  billableDays: number;
  alreadyExists: boolean;
}

export interface InvoiceDto {
  id: number;
  invoiceNumber: string;
  stayId: number;
  residentId: number;
  residentName: string;
  propertyId: number;
  propertyName: string;
  billingMonth: string;
  issueDate: string;
  dueDate: string;
  rentAmount: number;
  electricityAmount: number;
  otherCharges: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  status: InvoiceStatus;
  prorated: boolean;
  proratedDays: number | null;
  notes: string | null;
  voidReason: string | null;
  lineItems: Record<string, unknown>[];
}

interface InvoiceDetailRow {
  id: number;
  invoice_number: string;
  stay_id: number;
  resident_id: number;
  resident_name: string;
  property_id: number;
  property_name: string;
  billing_month: string;
  issue_date: string;
  due_date: string;
  rent_amount: string | number;
  electricity_amount: string | number;
  other_charges: string | number;
  total_amount: string | number;
  paid_amount: string | number;
  balance_due: string | number;
  status: InvoiceStatus;
  prorated: number | boolean;
  prorated_days: number | null;
  notes: string | null;
  void_reason: string | null;
}

const INVOICE_DETAIL_SELECT = `
  SELECT i.*, r.full_name AS resident_name, p.name AS property_name
  FROM invoices i
  JOIN residents r ON i.resident_id = r.id
  JOIN properties p ON i.property_id = p.id
`;

export function computeRecalculatedInvoice(params: {
  rentAmount: number;
  electricityAmount: number;
  otherCharges: number;
  paidAmount: number;
  status: InvoiceStatus;
  dueDate: string | null;
}): { totalAmount: number; balanceDue: number; status: InvoiceStatus } {
  const totalAmount = addMoney(addMoney(params.rentAmount, params.electricityAmount), params.otherCharges);
  const balanceDue = subMoney(totalAmount, params.paidAmount);
  if (params.status === InvoiceStatus.VOID) {
    return { totalAmount, balanceDue: 0, status: InvoiceStatus.VOID };
  }
  let status = params.status;
  if (balanceDue <= 0 && totalAmount > 0) {
    status = InvoiceStatus.PAID;
  } else if (params.paidAmount > 0) {
    status = InvoiceStatus.PARTIALLY_PAID;
  } else if (status !== InvoiceStatus.DRAFT) {
    if (params.dueDate && compareDates(todayDate(), params.dueDate) > 0) {
      status = InvoiceStatus.OVERDUE;
    } else {
      status = InvoiceStatus.ISSUED;
    }
  }
  return { totalAmount, balanceDue, status };
}

async function toInvoiceDto(i: InvoiceDetailRow, conn?: DbClient): Promise<InvoiceDto> {
  const lines = await query<{
    id: number;
    item_type: LineItemType;
    description: string;
    amount: string | number;
  }>('SELECT id, item_type, description, amount FROM invoice_line_items WHERE invoice_id = ? ORDER BY id ASC', [i.id], conn);

  return {
    id: Number(i.id),
    invoiceNumber: i.invoice_number,
    stayId: Number(i.stay_id),
    residentId: Number(i.resident_id),
    residentName: i.resident_name,
    propertyId: Number(i.property_id),
    propertyName: i.property_name,
    billingMonth: i.billing_month,
    issueDate: normalizeDateValue(i.issue_date)!,
    dueDate: normalizeDateValue(i.due_date)!,
    rentAmount: scaleMoney(i.rent_amount),
    electricityAmount: scaleMoney(i.electricity_amount),
    otherCharges: scaleMoney(i.other_charges),
    totalAmount: scaleMoney(i.total_amount),
    paidAmount: scaleMoney(i.paid_amount),
    balanceDue: scaleMoney(i.balance_due),
    status: i.status,
    prorated: Boolean(i.prorated),
    proratedDays: i.prorated_days !== null ? Number(i.prorated_days) : null,
    notes: i.notes ?? null,
    voidReason: i.void_reason ?? null,
    lineItems: lines.map((l) => ({
      id: Number(l.id),
      itemType: l.item_type,
      description: l.description,
      amount: scaleMoney(l.amount),
    })),
  };
}

export async function sumPendingDuesForResident(
  residentId: number,
  conn?: DbClient
): Promise<number> {
  const row = await queryOne<{ total: string | number | null }>(
    'SELECT COALESCE(SUM(balance_due), 0) AS total FROM invoices WHERE resident_id = ? AND status <> ?',
    [residentId, InvoiceStatus.VOID],
    conn
  );
  return scaleMoney(row?.total);
}

export async function sumPendingDuesForStay(
  stayId: number,
  conn?: DbClient
): Promise<number> {
  const row = await queryOne<{ total: string | number | null }>(
    'SELECT COALESCE(SUM(balance_due), 0) AS total FROM invoices WHERE stay_id = ? AND status <> ?',
    [stayId, InvoiceStatus.VOID],
    conn
  );
  return scaleMoney(row?.total);
}

export async function getInvoiceDto(id: number, conn?: DbClient): Promise<InvoiceDto> {
  const row = await queryOne<InvoiceDetailRow>(`${INVOICE_DETAIL_SELECT} WHERE i.id = ?`, [id], conn);
  if (!row) throw ApiError.notFound('Invoice not found');
  return toInvoiceDto(row, conn);
}

export async function listInvoices(
  tenantId: number,
  propertyId: number | null,
  residentId: number | null,
  month: string | null,
  status: InvoiceStatus | null
): Promise<InvoiceDto[]> {
  const normMonth = month && month.trim() ? month.trim() : null;
  const rows = await query<InvoiceDetailRow>(
    `${INVOICE_DETAIL_SELECT}
     WHERE p.owner_id = ?
       AND (? IS NULL OR p.id = ?)
       AND (? IS NULL OR r.id = ?)
       AND (? IS NULL OR i.billing_month = ?)
       AND (? IS NULL OR i.status = ?)
     ORDER BY i.billing_month DESC, i.id DESC`,
    [tenantId, propertyId, propertyId, residentId, residentId, normMonth, normMonth, status, status]
  );
  return Promise.all(rows.map((r) => toInvoiceDto(r)));
}

export async function previewMonthlyInvoices(
  tenantId: number,
  billingMonth: string,
  propertyId: number | null
): Promise<InvoicePreviewItem[]> {
  const monthEnd = yearMonthEnd(billingMonth);
  const activeStays = await query<{
    id: number;
    resident_id: number;
    resident_name: string;
    property_name: string;
    room_number: string;
    bed_label: string;
    move_in_date: string;
    monthly_rent: string | number;
  }>(
    `SELECT s.id, s.resident_id, r.full_name AS resident_name, p.name AS property_name,
            rm.room_number, b.bed_label, s.move_in_date, s.monthly_rent
     FROM stays s
     JOIN residents r ON s.resident_id = r.id
     JOIN beds b ON s.bed_id = b.id
     JOIN rooms rm ON b.room_id = rm.id
     JOIN floors fl ON rm.floor_id = fl.id
     JOIN properties p ON fl.property_id = p.id
     WHERE p.owner_id = ? AND s.status = ? AND (? IS NULL OR p.id = ?)
     ORDER BY p.name ASC, fl.floor_number ASC, rm.room_number ASC, b.bed_label ASC`,
    [tenantId, StayStatus.ACTIVE, propertyId, propertyId]
  );

  const previews: InvoicePreviewItem[] = [];
  for (const stay of activeStays) {
    const moveIn = normalizeDateValue(stay.move_in_date)!;
    if (compareDates(moveIn, monthEnd) > 0) continue;
    const pr = calculateProratedRent(scaleMoney(stay.monthly_rent), moveIn, billingMonth);
    const existsRow = await queryOne(
      'SELECT id FROM invoices WHERE stay_id = ? AND billing_month = ?',
      [stay.id, billingMonth]
    );
    previews.push({
      stayId: Number(stay.id),
      residentId: Number(stay.resident_id),
      residentName: stay.resident_name,
      propertyName: stay.property_name,
      roomBed: `Room ${stay.room_number} / ${stay.bed_label}`,
      moveInDate: moveIn,
      monthlyRent: scaleMoney(stay.monthly_rent),
      calculatedRent: pr.amount,
      prorated: pr.prorated,
      billableDays: pr.billableDays,
      alreadyExists: Boolean(existsRow),
    });
  }
  return previews;
}

export async function generateMonthlyInvoices(
  tenantId: number,
  billingMonth: string,
  propertyId: number | null,
  draft: boolean
): Promise<InvoiceDto[]> {
  const monthStart = yearMonthStart(billingMonth);
  const monthEnd = yearMonthEnd(billingMonth);
  const dueDate = addDays(monthStart, 5);

  return withTransaction(async (conn) => {
    const activeStays = await query<{
      id: number;
      resident_id: number;
      property_id: number;
      move_in_date: string;
      monthly_rent: string | number;
    }>(
      `SELECT s.id, s.resident_id, p.id AS property_id, s.move_in_date, s.monthly_rent
       FROM stays s
       JOIN beds b ON s.bed_id = b.id
       JOIN rooms rm ON b.room_id = rm.id
       JOIN floors fl ON rm.floor_id = fl.id
       JOIN properties p ON fl.property_id = p.id
       WHERE p.owner_id = ? AND s.status = ? AND (? IS NULL OR p.id = ?)
       ORDER BY p.name ASC, fl.floor_number ASC, rm.room_number ASC, b.bed_label ASC`,
      [tenantId, StayStatus.ACTIVE, propertyId, propertyId],
      conn
    );

    const created: InvoiceDto[] = [];
    for (const stay of activeStays) {
      const moveIn = normalizeDateValue(stay.move_in_date)!;
      if (compareDates(moveIn, monthEnd) > 0) continue;

      const exists = await queryOne(
        'SELECT id FROM invoices WHERE stay_id = ? AND billing_month = ?',
        [stay.id, billingMonth],
        conn
      );
      if (exists) continue;

      const pr = calculateProratedRent(scaleMoney(stay.monthly_rent), moveIn, billingMonth);
      const initialStatus = draft ? InvoiceStatus.DRAFT : InvoiceStatus.ISSUED;
      const calc = computeRecalculatedInvoice({
        rentAmount: pr.amount,
        electricityAmount: 0,
        otherCharges: 0,
        paidAmount: 0,
        status: initialStatus,
        dueDate,
      });

      const invNo = `INV-${billingMonth}-${stay.id}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
      const res = await execute(
        `INSERT INTO invoices (
           invoice_number, stay_id, resident_id, property_id, billing_month,
           issue_date, due_date, rent_amount, electricity_amount, other_charges,
           total_amount, paid_amount, balance_due, status, prorated, prorated_days
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0.00, 0.00, ?, 0.00, ?, ?, ?, ?)`,
        [
          invNo,
          stay.id,
          stay.resident_id,
          stay.property_id,
          billingMonth,
          monthStart,
          dueDate,
          pr.amount,
          calc.totalAmount,
          calc.balanceDue,
          calc.status,
          pr.prorated,
          pr.billableDays,
        ],
        conn
      );

      const desc = pr.prorated
        ? `Prorated Monthly Rent (${pr.billableDays} days, ${billingMonth})`
        : `Monthly Rent (${billingMonth})`;
      await execute(
        'INSERT INTO invoice_line_items (invoice_id, item_type, description, amount) VALUES (?, ?, ?, ?)',
        [res.insertId, LineItemType.RENT, desc, pr.amount],
        conn
      );

      created.push(await getInvoiceDto(res.insertId, conn));
    }

    return created;
  });
}

export async function addCharge(
  invoiceId: number,
  type: LineItemType,
  description: string,
  amount: number
): Promise<InvoiceDto> {
  return withTransaction(async (conn) => {
    const inv = await queryOne<InvoiceDetailRow>(`${INVOICE_DETAIL_SELECT} WHERE i.id = ?`, [invoiceId], conn);
    if (!inv) throw ApiError.notFound('Invoice not found');
    if (inv.status === InvoiceStatus.VOID) {
      throw ApiError.badRequest('Cannot add charges to a void invoice.');
    }

    const amt = scaleMoney(amount);
    if (amt <= 0) throw ApiError.badRequest('Charge amount must be positive.');

    let rent = scaleMoney(inv.rent_amount);
    let elec = scaleMoney(inv.electricity_amount);
    let other = scaleMoney(inv.other_charges);

    if (type === LineItemType.ELECTRICITY) elec = addMoney(elec, amt);
    else if (type === LineItemType.RENT) rent = addMoney(rent, amt);
    else other = addMoney(other, amt);

    const calc = computeRecalculatedInvoice({
      rentAmount: rent,
      electricityAmount: elec,
      otherCharges: other,
      paidAmount: scaleMoney(inv.paid_amount),
      status: inv.status,
      dueDate: normalizeDateValue(inv.due_date),
    });

    await execute(
      `UPDATE invoices
       SET rent_amount = ?, electricity_amount = ?, other_charges = ?,
           total_amount = ?, balance_due = ?, status = ?
       WHERE id = ?`,
      [rent, elec, other, calc.totalAmount, calc.balanceDue, calc.status, invoiceId],
      conn
    );

    await execute(
      'INSERT INTO invoice_line_items (invoice_id, item_type, description, amount) VALUES (?, ?, ?, ?)',
      [invoiceId, type, description, amt],
      conn
    );

    return getInvoiceDto(invoiceId, conn);
  });
}

export async function issueDraftInvoice(invoiceId: number): Promise<InvoiceDto> {
  return withTransaction(async (conn) => {
    const inv = await queryOne<InvoiceDetailRow>(`${INVOICE_DETAIL_SELECT} WHERE i.id = ?`, [invoiceId], conn);
    if (!inv) throw ApiError.notFound('Invoice not found');
    if (inv.status !== InvoiceStatus.DRAFT) {
      throw ApiError.badRequest('Only DRAFT invoices can be issued.');
    }

    const calc = computeRecalculatedInvoice({
      rentAmount: scaleMoney(inv.rent_amount),
      electricityAmount: scaleMoney(inv.electricity_amount),
      otherCharges: scaleMoney(inv.other_charges),
      paidAmount: scaleMoney(inv.paid_amount),
      status: InvoiceStatus.ISSUED,
      dueDate: normalizeDateValue(inv.due_date),
    });

    await execute(
      'UPDATE invoices SET status = ?, total_amount = ?, balance_due = ? WHERE id = ?',
      [calc.status, calc.totalAmount, calc.balanceDue, invoiceId],
      conn
    );

    return getInvoiceDto(invoiceId, conn);
  });
}

export async function voidInvoice(invoiceId: number, reason: string): Promise<InvoiceDto> {
  if (!reason || !reason.trim()) {
    throw ApiError.badRequest('Void reason is mandatory.');
  }
  return withTransaction(async (conn) => {
    const inv = await queryOne<{ id: number; paid_amount: string | number }>(
      'SELECT id, paid_amount FROM invoices WHERE id = ?',
      [invoiceId],
      conn
    );
    if (!inv) throw ApiError.notFound('Invoice not found');
    if (scaleMoney(inv.paid_amount) > 0) {
      throw ApiError.conflict('Cannot void an invoice that has active payments. Reverse payments first.');
    }

    await execute(
      'UPDATE invoices SET status = ?, void_reason = ?, balance_due = 0.00 WHERE id = ?',
      [InvoiceStatus.VOID, reason.trim(), invoiceId],
      conn
    );

    return getInvoiceDto(invoiceId, conn);
  });
}
