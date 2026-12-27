import crypto from 'crypto';
import { execute, query, queryOne, withTransaction, type DbClient } from '../db/pool.js';
import {
  BedStatus,
  BookingStatus,
  DepositTransactionType,
  InvoiceStatus,
  LineItemType,
  ResidentStatus,
  StayStatus,
} from '../models/enums.js';
import { ApiError } from '../utils/apiError.js';
import {
  addDays,
  compareDates,
  daysBetween,
  daysInMonth,
  formatLocalDate,
  normalizeDateValue,
  todayDate,
} from '../utils/date.js';
import { addMoney, roundHalfUp, scaleMoney, subMoney } from '../utils/money.js';
import { computeRecalculatedInvoice, sumPendingDuesForResident, sumPendingDuesForStay } from './invoiceService.js';
import { computeDepositBalances, findActiveStayLocationForResident } from './stayService.js';

export interface UnpaidItemDto {
  residentId: number;
  residentName: string;
  mobile: string;
  propertyName: string;
  roomNumber: string;
  bedLabel: string;
  amountDue: number;
  daysLate: number;
  earliestDueDate: string;
  unpaidInvoices: Record<string, unknown>[];
}

export interface EmptyBedDto {
  bedId: number;
  propertyId: number;
  propertyName: string;
  floorName: string;
  roomNumber: string;
  bedLabel: string;
  monthlyRent: number;
  emptyDays: number;
  lostThisMonth: number;
}

export interface LeavingSoonDto {
  stayId: number;
  residentId: number;
  residentName: string;
  mobile: string;
  propertyName: string;
  roomNumber: string;
  bedLabel: string;
  expectedMoveOutDate: string;
  daysUntilLeaving: number;
  pendingDues: number;
  depositHeld: number;
  refundAfterDues: number;
}

export interface SearchResultDto {
  residentId: number;
  residentName: string;
  mobile: string;
  status: ResidentStatus;
  propertyName: string | null;
  roomNumber: string | null;
  bedLabel: string | null;
  outstandingDues: number;
}

export interface ChangeRoomCmd {
  stayId: number;
  newBedId: number;
  changeDate: string;
  newMonthlyRent?: number | null;
  notes?: string | null;
}

function matchesBucket(daysLate: number, bucket: string | null | undefined): boolean {
  if (!bucket || !bucket.trim() || bucket.toUpperCase() === 'ALL') return true;
  switch (bucket.toUpperCase()) {
    case 'UP_TO_7':
      return daysLate <= 7;
    case 'DAYS_8_30':
      return daysLate >= 8 && daysLate <= 30;
    case 'OVER_30':
      return daysLate > 30;
    default:
      return true;
  }
}

export async function getHomeSummary(ownerId: number) {
  const unpaid = await getUnpaidList(ownerId, 'ALL');
  const empty = await getEmptyBeds(ownerId);
  const leaving = await getLeavingSoon(ownerId);

  const resCountRow = await queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM residents WHERE owner_id = ?',
    [ownerId]
  );
  const bkCountRow = await queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM bookings WHERE status IN (?, ?)',
    [BookingStatus.BOOKED, BookingStatus.CONFIRMED]
  );

  return {
    unpaidCount: unpaid.items.length,
    unpaidTotal: unpaid.totalAmountDue,
    emptyBedsCount: empty.beds.length,
    emptyBedsLostThisMonth: empty.totalLostThisMonth,
    leavingSoonCount: leaving.length,
    residentsCount: Number(resCountRow?.cnt ?? 0),
    activeBookingsCount: Number(bkCountRow?.cnt ?? 0),
  };
}

export async function getUnpaidList(tenantId: number, bucket: string) {
  const today = todayDate();
  const unpaidRows = await query<{
    id: number;
    invoice_number: string;
    billing_month: string;
    due_date: string;
    balance_due: string | number;
    resident_id: number;
    resident_name: string;
    mobile: string;
    property_name: string;
  }>(
    `SELECT i.id, i.invoice_number, i.billing_month, i.due_date, i.balance_due,
            r.id AS resident_id, r.full_name AS resident_name, r.mobile,
            p.name AS property_name
     FROM invoices i
     JOIN residents r ON i.resident_id = r.id
     JOIN properties p ON i.property_id = p.id
     WHERE p.owner_id = ? AND i.status <> ? AND i.balance_due > 0
     ORDER BY i.due_date ASC`,
    [tenantId, InvoiceStatus.VOID]
  );

  const byResident = new Map<number, typeof unpaidRows>();
  for (const row of unpaidRows) {
    const rid = Number(row.resident_id);
    const list = byResident.get(rid) ?? [];
    list.push(row);
    byResident.set(rid, list);
  }

  const items: UnpaidItemDto[] = [];
  for (const [residentId, invs] of byResident.entries()) {
    let totalDue = 0;
    for (const inv of invs) totalDue = addMoney(totalDue, inv.balance_due);
    const earliestDue = normalizeDateValue(invs[0].due_date)!;
    const daysLate = Math.max(0, daysBetween(earliestDue, today));

    if (!matchesBucket(daysLate, bucket)) continue;

    const activeStay = await findActiveStayLocationForResident(residentId);

    items.push({
      residentId,
      residentName: invs[0].resident_name,
      mobile: invs[0].mobile,
      propertyName: invs[0].property_name,
      roomNumber: activeStay ? activeStay.roomNumber : '—',
      bedLabel: activeStay ? activeStay.bedLabel : 'Checked out',
      amountDue: scaleMoney(totalDue),
      daysLate,
      earliestDueDate: earliestDue,
      unpaidInvoices: invs.map((i) => ({
        id: Number(i.id),
        invoiceNumber: i.invoice_number,
        billingMonth: i.billing_month,
        dueDate: normalizeDateValue(i.due_date),
        balanceDue: scaleMoney(i.balance_due),
      })),
    });
  }

  items.sort((a, b) => {
    if (b.daysLate !== a.daysLate) return b.daysLate - a.daysLate;
    return b.amountDue - a.amountDue;
  });

  let grandTotal = 0;
  for (const item of items) grandTotal = addMoney(grandTotal, item.amountDue);

  return {
    items,
    totalAmountDue: scaleMoney(grandTotal),
  };
}

export async function getEmptyBeds(tenantId: number, asOf = todayDate()) {
  const availableBeds = await query<{
    bed_id: number;
    bed_label: string;
    created_at: Date | string | null;
    room_number: string;
    base_rent: string | number;
    floor_name: string;
    property_id: number;
    property_name: string;
  }>(
    `SELECT b.id AS bed_id, b.bed_label, b.created_at,
            rm.room_number, rm.base_rent,
            fl.name AS floor_name,
            p.id AS property_id, p.name AS property_name
     FROM beds b
     JOIN rooms rm ON b.room_id = rm.id
     JOIN floors fl ON rm.floor_id = fl.id
     JOIN properties p ON fl.property_id = p.id
     WHERE p.owner_id = ? AND b.archived = FALSE AND b.status = ?`,
    [tenantId, BedStatus.AVAILABLE]
  );

  const lastMoveOuts = await query<{ bed_id: number; last_move_out: string }>(
    `SELECT bed_id, MAX(move_out_date) AS last_move_out
     FROM stays
     WHERE move_out_date IS NOT NULL
     GROUP BY bed_id`
  );
  const lastMoveOutByBed = new Map<number, string>(
    lastMoveOuts.map((r) => [Number(r.bed_id), normalizeDateValue(r.last_move_out)!])
  );

  const [year, month, dayOfMonth] = asOf.split('-').map(Number);
  const totalDaysInMonth = daysInMonth(year, month);

  const beds: EmptyBedDto[] = [];
  let totalLost = 0;

  for (const b of availableBeds) {
    let vacantSince = lastMoveOutByBed.get(Number(b.bed_id));
    if (!vacantSince) {
      if (b.created_at) {
        vacantSince = b.created_at instanceof Date ? formatLocalDate(b.created_at) : normalizeDateValue(b.created_at) || asOf;
      } else {
        vacantSince = asOf;
      }
    }
    const emptyDays = Math.max(0, daysBetween(vacantSince, asOf));
    const emptyDaysThisMonth = Math.min(emptyDays, dayOfMonth);
    const rent = scaleMoney(b.base_rent);
    const lost = roundHalfUp((rent * emptyDaysThisMonth) / totalDaysInMonth);
    totalLost = addMoney(totalLost, lost);

    beds.push({
      bedId: Number(b.bed_id),
      propertyId: Number(b.property_id),
      propertyName: b.property_name,
      floorName: b.floor_name,
      roomNumber: b.room_number,
      bedLabel: b.bed_label,
      monthlyRent: rent,
      emptyDays,
      lostThisMonth: lost,
    });
  }

  beds.sort((a, b) => b.emptyDays - a.emptyDays);

  return {
    beds,
    totalLostThisMonth: scaleMoney(totalLost),
  };
}

export async function getLeavingSoon(tenantId: number): Promise<LeavingSoonDto[]> {
  const today = todayDate();
  const stays = await query<{
    id: number;
    resident_id: number;
    resident_name: string;
    mobile: string;
    property_name: string;
    room_number: string;
    bed_label: string;
    expected_move_out_date: string;
  }>(
    `SELECT s.id, s.resident_id, r.full_name AS resident_name, r.mobile,
            p.name AS property_name, rm.room_number, b.bed_label, s.expected_move_out_date
     FROM stays s
     JOIN residents r ON s.resident_id = r.id
     JOIN beds b ON s.bed_id = b.id
     JOIN rooms rm ON b.room_id = rm.id
     JOIN floors fl ON rm.floor_id = fl.id
     JOIN properties p ON fl.property_id = p.id
     WHERE p.owner_id = ? AND s.status = ? AND s.expected_move_out_date IS NOT NULL
     ORDER BY s.expected_move_out_date ASC`,
    [tenantId, StayStatus.ACTIVE]
  );

  const result: LeavingSoonDto[] = [];
  for (const s of stays) {
    const expDate = normalizeDateValue(s.expected_move_out_date)!;
    const daysUntilLeaving = daysBetween(today, expDate);

    const pendingDues = await sumPendingDuesForStay(Number(s.id));

    const depositHeld = (await computeDepositBalances(Number(s.id))).currentBalance;
    let refundAfterDues = subMoney(depositHeld, pendingDues);
    if (refundAfterDues < 0) refundAfterDues = 0;

    result.push({
      stayId: Number(s.id),
      residentId: Number(s.resident_id),
      residentName: s.resident_name,
      mobile: s.mobile,
      propertyName: s.property_name,
      roomNumber: s.room_number,
      bedLabel: s.bed_label,
      expectedMoveOutDate: expDate,
      daysUntilLeaving,
      pendingDues: scaleMoney(pendingDues),
      depositHeld: scaleMoney(depositHeld),
      refundAfterDues: scaleMoney(refundAfterDues),
    });
  }

  return result;
}

export async function search(ownerId: number, q: string): Promise<SearchResultDto[]> {
  if (!q || !q.trim()) return [];
  const needle = q.trim().toLowerCase();

  const residents = await query<{
    id: number;
    full_name: string;
    mobile: string;
    status: ResidentStatus;
  }>('SELECT id, full_name, mobile, status FROM residents WHERE owner_id = ? ORDER BY created_at DESC', [ownerId]);

  const matches: SearchResultDto[] = [];
  for (const r of residents) {
    const activeStay = await findActiveStayLocationForResident(r.id);

    const prop = activeStay?.propertyName ?? '';
    const room = activeStay?.roomNumber ?? '';
    const bed = activeStay?.bedLabel ?? '';

    const hit =
      r.full_name.toLowerCase().includes(needle) ||
      r.mobile.toLowerCase().includes(needle) ||
      room.toLowerCase().includes(needle) ||
      bed.toLowerCase().includes(needle);
    if (!hit) continue;

    const dues = await sumPendingDuesForResident(r.id);

    matches.push({
      residentId: Number(r.id),
      residentName: r.full_name,
      mobile: r.mobile,
      status: r.status,
      propertyName: prop || null,
      roomNumber: room || null,
      bedLabel: bed || null,
      outstandingDues: scaleMoney(dues),
    });
  }
  return matches;
}

async function createProratedRoomChangeInvoice(
  conn: DbClient,
  stayId: number,
  residentId: number,
  propertyId: number,
  ym: string,
  amount: number,
  days: number,
  label: string
) {
  const today = todayDate();
  const dueDate = addDays(today, 5);
  const invNo = `INV-${ym}-${stayId}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const res = await execute(
    `INSERT INTO invoices (
       invoice_number, stay_id, resident_id, property_id, billing_month,
       issue_date, due_date, rent_amount, electricity_amount, other_charges,
       total_amount, paid_amount, balance_due, status, prorated, prorated_days, notes
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0.00, 0.00, ?, 0.00, ?, ?, TRUE, ?, ?)`,
    [
      invNo,
      stayId,
      residentId,
      propertyId,
      ym,
      today,
      dueDate,
      amount,
      amount,
      amount,
      InvoiceStatus.ISSUED,
      days,
      `Prorated rent for ${label} (${days} days)`,
    ],
    conn
  );

  await execute(
    'INSERT INTO invoice_line_items (invoice_id, item_type, description, amount) VALUES (?, ?, ?, ?)',
    [res.insertId, LineItemType.RENT, `Prorated Rent — ${label} (${days} days)`, amount],
    conn
  );
}

export async function changeRoom(cmd: ChangeRoomCmd) {
  return withTransaction(async (conn) => {
    const oldStay = await queryOne<{
      id: number;
      resident_id: number;
      bed_id: number;
      move_in_date: string;
      monthly_rent: string | number;
      expected_deposit: string | number;
      status: StayStatus;
    }>('SELECT * FROM stays WHERE id = ?', [cmd.stayId], conn);
    if (!oldStay) throw ApiError.notFound('Active stay not found');
    if (oldStay.status !== StayStatus.ACTIVE) {
      throw ApiError.badRequest('Only an active stay can change rooms.');
    }

    const changeDate = cmd.changeDate || todayDate();
    const oldMoveIn = normalizeDateValue(oldStay.move_in_date)!;
    if (compareDates(changeDate, oldMoveIn) < 0) {
      throw ApiError.badRequest('Room change date cannot be before move-in date.');
    }

    const oldBed = await queryOne<{
      id: number;
      bed_label: string;
      room_number: string;
      property_id: number;
    }>(
      `SELECT b.id, b.bed_label, rm.room_number, fl.property_id
       FROM beds b JOIN rooms rm ON b.room_id = rm.id JOIN floors fl ON rm.floor_id = fl.id
       WHERE b.id = ? FOR UPDATE`,
      [oldStay.bed_id],
      conn
    );
    if (!oldBed) throw ApiError.notFound('Current bed not found');

    const newBed = await queryOne<{
      id: number;
      bed_label: string;
      status: BedStatus;
      archived: number | boolean;
      room_number: string;
      base_rent: string | number;
      property_id: number;
    }>(
      `SELECT b.id, b.bed_label, b.status, b.archived, rm.room_number, rm.base_rent, fl.property_id
       FROM beds b JOIN rooms rm ON b.room_id = rm.id JOIN floors fl ON rm.floor_id = fl.id
       WHERE b.id = ? FOR UPDATE`,
      [cmd.newBedId],
      conn
    );
    if (!newBed) throw ApiError.notFound('New bed not found');

    if (Number(oldBed.id) === Number(newBed.id)) {
      throw ApiError.badRequest('Please choose a different bed.');
    }
    if (Boolean(newBed.archived) || newBed.status !== BedStatus.AVAILABLE) {
      throw ApiError.conflict(`Bed ${newBed.bed_label} is not available.`);
    }

    const newRent =
      cmd.newMonthlyRent && cmd.newMonthlyRent > 0
        ? scaleMoney(cmd.newMonthlyRent)
        : scaleMoney(newBed.base_rent);

    // 1. Close old stay & release old bed
    const oldEnd = compareDates(changeDate, oldMoveIn) > 0 ? addDays(changeDate, -1) : changeDate;
    await execute(
      `UPDATE stays SET
         move_out_date = ?, checkout_reason = ?, settlement_notes = ?,
         status = ?, active_bed_id = NULL
       WHERE id = ?`,
      [
        oldEnd,
        `Changed room to ${newBed.room_number} / ${newBed.bed_label}`,
        cmd.notes ?? null,
        StayStatus.CHECKED_OUT,
        oldStay.id,
      ],
      conn
    );
    await execute('UPDATE beds SET status = ? WHERE id = ?', [BedStatus.AVAILABLE, oldBed.id], conn);

    // 2. Occupy new bed & open new stay
    await execute('UPDATE beds SET status = ? WHERE id = ?', [BedStatus.OCCUPIED, newBed.id], conn);
    const newStayRes = await execute(
      `INSERT INTO stays (resident_id, bed_id, move_in_date, monthly_rent, expected_deposit, status, active_bed_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        oldStay.resident_id,
        newBed.id,
        changeDate,
        newRent,
        scaleMoney(oldStay.expected_deposit),
        StayStatus.ACTIVE,
        newBed.id,
      ],
      conn
    );
    const newStayId = newStayRes.insertId;

    // 3. Carry forward held deposit
    const heldDeposit = (await computeDepositBalances(Number(oldStay.id), conn)).currentBalance;
    if (heldDeposit > 0) {
      await execute(
        `INSERT INTO deposit_transactions (stay_id, resident_id, transaction_type, amount, transaction_date, reason)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          oldStay.id,
          oldStay.resident_id,
          DepositTransactionType.DEDUCTION,
          heldDeposit,
          changeDate,
          `Deposit transferred to Stay #${newStayId} (Room Change)`,
        ],
        conn
      );
      await execute(
        `INSERT INTO deposit_transactions (stay_id, resident_id, transaction_type, amount, transaction_date, reason)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          newStayId,
          oldStay.resident_id,
          DepositTransactionType.RECEIVED,
          heldDeposit,
          changeDate,
          `Deposit carried forward from Stay #${oldStay.id} (Room Change)`,
        ],
        conn
      );
    }

    // 4. Prorate rent for changeDate month
    const ym = changeDate.slice(0, 7);
    const [year, month, changeDay] = changeDate.split('-').map(Number);
    const totalDays = daysInMonth(year, month);
    const monthStart = `${ym}-01`;
    const oldStartDay = compareDates(oldMoveIn, monthStart) > 0 ? Number(oldMoveIn.slice(8, 10)) : 1;
    const oldDays = Math.max(0, changeDay - oldStartDay);
    const newDays = totalDays - changeDay + 1;

    const oldProrated = roundHalfUp((scaleMoney(oldStay.monthly_rent) * oldDays) / totalDays);
    const newProrated = roundHalfUp((newRent * newDays) / totalDays);

    const existingOldInv = await queryOne<{
      id: number;
      electricity_amount: string | number;
      other_charges: string | number;
      paid_amount: string | number;
      status: InvoiceStatus;
      due_date: string;
    }>('SELECT * FROM invoices WHERE stay_id = ? AND billing_month = ?', [oldStay.id, ym], conn);

    if (existingOldInv && existingOldInv.status !== InvoiceStatus.VOID) {
      const calc = computeRecalculatedInvoice({
        rentAmount: oldProrated,
        electricityAmount: scaleMoney(existingOldInv.electricity_amount),
        otherCharges: scaleMoney(existingOldInv.other_charges),
        paidAmount: scaleMoney(existingOldInv.paid_amount),
        status: existingOldInv.status,
        dueDate: normalizeDateValue(existingOldInv.due_date),
      });
      await execute(
        `UPDATE invoices
         SET rent_amount = ?, prorated = TRUE, prorated_days = ?, notes = ?,
             total_amount = ?, balance_due = ?, status = ?
         WHERE id = ?`,
        [
          oldProrated,
          oldDays,
          `Prorated for ${oldDays} day(s) before room change on ${changeDate}`,
          calc.totalAmount,
          calc.balanceDue,
          calc.status,
          existingOldInv.id,
        ],
        conn
      );
    } else if (oldDays > 0) {
      await createProratedRoomChangeInvoice(
        conn,
        Number(oldStay.id),
        Number(oldStay.resident_id),
        Number(oldBed.property_id),
        ym,
        oldProrated,
        oldDays,
        `Old bed (${oldBed.bed_label})`
      );
    }

    if (newDays > 0) {
      await createProratedRoomChangeInvoice(
        conn,
        newStayId,
        Number(oldStay.resident_id),
        Number(newBed.property_id),
        ym,
        newProrated,
        newDays,
        `New bed (${newBed.bed_label})`
      );
    }

    return {
      oldStayId: Number(oldStay.id),
      newStayId,
      oldBedLabel: oldBed.bed_label,
      newBedLabel: newBed.bed_label,
      changeDate,
      oldDays,
      oldProratedRent: oldProrated,
      newDays,
      newProratedRent: newProrated,
      depositCarriedForward: heldDeposit,
    };
  });
}
