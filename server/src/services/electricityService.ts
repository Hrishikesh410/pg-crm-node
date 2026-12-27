import { execute, query, queryOne, withTransaction, type DbClient } from '../db/pool.js';
import { InvoiceStatus, LineItemType, StayStatus } from '../models/enums.js';
import { ApiError } from '../utils/apiError.js';
import { normalizeDateValue } from '../utils/date.js';
import { addMoney, formatMoney, scaleMoney, splitEquallyExact, subMoney } from '../utils/money.js';
import { computeRecalculatedInvoice } from './invoiceService.js';

export interface CreateElectricityCmd {
  roomId: number;
  billingMonth: string;
  previousReading: number;
  currentReading: number;
  ratePerUnit: number;
  addToInvoices: boolean;
  notes?: string | null;
}

export interface ElectricityBillDto {
  id: number;
  propertyId: number;
  propertyName: string;
  floorId: number;
  floorName: string;
  roomId: number;
  roomNumber: string;
  billingMonth: string;
  previousReading: number;
  currentReading: number;
  unitsConsumed: number;
  ratePerUnit: number;
  totalAmount: number;
  billedToInvoices: boolean;
  notes: string | null;
  shares: Record<string, unknown>[];
}

interface BillDetailRow {
  id: number;
  property_id: number;
  property_name: string;
  floor_id: number;
  floor_name: string;
  room_id: number;
  room_number: string;
  billing_month: string;
  previous_reading: string | number;
  current_reading: string | number;
  units_consumed: string | number;
  rate_per_unit: string | number;
  total_amount: string | number;
  billed_to_invoices: number | boolean;
  notes: string | null;
}

const BILL_DETAIL_SELECT = `
  SELECT e.*, p.name AS property_name, fl.id AS floor_id, fl.name AS floor_name, r.room_number
  FROM electricity_bills e
  JOIN properties p ON e.property_id = p.id
  JOIN rooms r ON e.room_id = r.id
  JOIN floors fl ON r.floor_id = fl.id
`;

async function toBillDto(e: BillDetailRow, conn?: DbClient): Promise<ElectricityBillDto> {
  const shares = await query<{
    id: number;
    stay_id: number;
    resident_id: number;
    resident_name: string;
    share_amount: string | number;
    invoice_id: number | null;
    invoice_number: string | null;
  }>(
    `SELECT es.id, es.stay_id, es.resident_id, r.full_name AS resident_name,
            es.share_amount, es.invoice_id, i.invoice_number
     FROM electricity_shares es
     JOIN residents r ON es.resident_id = r.id
     LEFT JOIN invoices i ON es.invoice_id = i.id
     WHERE es.electricity_bill_id = ?
     ORDER BY es.id ASC`,
    [e.id],
    conn
  );

  return {
    id: Number(e.id),
    propertyId: Number(e.property_id),
    propertyName: e.property_name,
    floorId: Number(e.floor_id),
    floorName: e.floor_name,
    roomId: Number(e.room_id),
    roomNumber: e.room_number,
    billingMonth: e.billing_month,
    previousReading: scaleMoney(e.previous_reading),
    currentReading: scaleMoney(e.current_reading),
    unitsConsumed: scaleMoney(e.units_consumed),
    ratePerUnit: scaleMoney(e.rate_per_unit),
    totalAmount: scaleMoney(e.total_amount),
    billedToInvoices: Boolean(e.billed_to_invoices),
    notes: e.notes ?? null,
    shares: shares.map((s) => ({
      id: Number(s.id),
      stayId: Number(s.stay_id),
      residentId: Number(s.resident_id),
      residentName: s.resident_name,
      shareAmount: scaleMoney(s.share_amount),
      invoiceId: s.invoice_id !== null ? Number(s.invoice_id) : null,
      invoiceNumber: s.invoice_number ?? null,
    })),
  };
}

export async function listBills(
  tenantId: number,
  propertyId: number | null,
  month: string | null
): Promise<ElectricityBillDto[]> {
  const normMonth = month && month.trim() ? month.trim() : null;
  const rows = await query<BillDetailRow>(
    `${BILL_DETAIL_SELECT}
     WHERE p.owner_id = ?
       AND (? IS NULL OR p.id = ?)
       AND (? IS NULL OR e.billing_month = ?)
     ORDER BY e.billing_month DESC, e.id DESC`,
    [tenantId, propertyId, propertyId, normMonth, normMonth]
  );
  return Promise.all(rows.map((r) => toBillDto(r)));
}

export async function createAndSplitBill(cmd: CreateElectricityCmd): Promise<ElectricityBillDto> {
  return withTransaction(async (conn) => {
    const room = await queryOne<{
      id: number;
      room_number: string;
      property_id: number;
    }>(
      `SELECT r.id, r.room_number, fl.property_id
       FROM rooms r
       JOIN floors fl ON r.floor_id = fl.id
       WHERE r.id = ?`,
      [cmd.roomId],
      conn
    );
    if (!room) throw ApiError.notFound('Room not found');

    const exists = await queryOne(
      'SELECT id FROM electricity_bills WHERE room_id = ? AND billing_month = ?',
      [room.id, cmd.billingMonth],
      conn
    );
    if (exists) {
      throw ApiError.conflict(
        `Electricity bill already recorded for Room ${room.room_number} in ${cmd.billingMonth}.`
      );
    }

    const prev = scaleMoney(cmd.previousReading);
    const curr = scaleMoney(cmd.currentReading);
    const rate = scaleMoney(cmd.ratePerUnit);

    if (curr < prev) {
      throw ApiError.badRequest('Current meter reading cannot be less than previous reading.');
    }
    if (rate <= 0) {
      throw ApiError.badRequest('Rate per unit must be positive.');
    }

    const activeStays = await query<{ id: number; resident_id: number }>(
      `SELECT s.id, s.resident_id
       FROM stays s
       JOIN beds b ON s.bed_id = b.id
       WHERE b.room_id = ? AND s.status = ?`,
      [room.id, StayStatus.ACTIVE],
      conn
    );
    if (activeStays.length === 0) {
      throw ApiError.badRequest(
        `No active residents in Room ${room.room_number} to split electricity bill.`
      );
    }

    const units = scaleMoney(subMoney(curr, prev));
    const totalAmount = scaleMoney(units * rate);
    const exactShares = splitEquallyExact(totalAmount, activeStays.length);

    const billRes = await execute(
      `INSERT INTO electricity_bills (
         property_id, room_id, billing_month, previous_reading, current_reading,
         units_consumed, rate_per_unit, total_amount, billed_to_invoices, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        room.property_id,
        room.id,
        cmd.billingMonth,
        prev,
        curr,
        units,
        rate,
        totalAmount,
        cmd.addToInvoices,
        cmd.notes ?? null,
      ],
      conn
    );
    const billId = billRes.insertId;

    for (let i = 0; i < activeStays.length; i++) {
      const stay = activeStays[i];
      const shareAmt = exactShares[i];
      let targetInvoiceId: number | null = null;

      if (cmd.addToInvoices) {
        const inv = await queryOne<{
          id: number;
          rent_amount: string | number;
          electricity_amount: string | number;
          other_charges: string | number;
          paid_amount: string | number;
          status: InvoiceStatus;
          due_date: string;
        }>(
          'SELECT * FROM invoices WHERE stay_id = ? AND billing_month = ?',
          [stay.id, cmd.billingMonth],
          conn
        );
        if (inv && inv.status !== InvoiceStatus.VOID) {
          targetInvoiceId = Number(inv.id);
          const newElec = addMoney(inv.electricity_amount, shareAmt);
          const calc = computeRecalculatedInvoice({
            rentAmount: scaleMoney(inv.rent_amount),
            electricityAmount: newElec,
            otherCharges: scaleMoney(inv.other_charges),
            paidAmount: scaleMoney(inv.paid_amount),
            status: inv.status,
            dueDate: normalizeDateValue(inv.due_date),
          });
          await execute(
            'UPDATE invoices SET electricity_amount = ?, total_amount = ?, balance_due = ?, status = ? WHERE id = ?',
            [newElec, calc.totalAmount, calc.balanceDue, calc.status, inv.id],
            conn
          );
          await execute(
            'INSERT INTO invoice_line_items (invoice_id, item_type, description, amount) VALUES (?, ?, ?, ?)',
            [
              inv.id,
              LineItemType.ELECTRICITY,
              `Electricity Share - Room ${room.room_number} (${formatMoney(units)} units @ ₹${formatMoney(rate)})`,
              shareAmt,
            ],
            conn
          );
        }
      }

      await execute(
        `INSERT INTO electricity_shares (electricity_bill_id, stay_id, resident_id, invoice_id, share_amount)
         VALUES (?, ?, ?, ?, ?)`,
        [billId, stay.id, stay.resident_id, targetInvoiceId, shareAmt],
        conn
      );
    }

    const created = await queryOne<BillDetailRow>(`${BILL_DETAIL_SELECT} WHERE e.id = ?`, [billId], conn);
    return toBillDto(created!, conn);
  });
}
