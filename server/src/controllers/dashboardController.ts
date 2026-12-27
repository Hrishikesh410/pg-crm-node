import type { Request, Response } from 'express';
import { query } from '../db/pool.js';
import {
  BedStatus,
  BookingStatus,
  InvoiceStatus,
  PAYMENT_METHOD_VALUES,
  PaymentStatus,
  StayStatus,
  TicketStatus,
} from '../models/enums.js';
import { getTenantId } from '../middleware/security.js';
import { computeTokenHeld } from '../services/bookingService.js';
import { computeDepositBalances } from '../services/stayService.js';
import { assertPropertyOwnedByTenant } from '../utils/tenantGuard.js';
import {
  addDays,
  compareDates,
  currentYearMonth,
  minusMonths,
  normalizeDateValue,
  todayDate,
  yearMonthEnd,
  yearMonthStart,
} from '../utils/date.js';
import { addMoney, roundToOneDecimal, scaleMoney } from '../utils/money.js';
import { parseOptionalInt } from '../utils/validate.js';

export async function getDashboard(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const propertyId = parseOptionalInt(req.query.propertyId);
  if (propertyId !== null) {
    await assertPropertyOwnedByTenant(tenantId, propertyId);
  }
  const monthParam =
    typeof req.query.month === 'string' && req.query.month.trim() ? req.query.month.trim() : null;
  const targetMonth = monthParam ?? currentYearMonth();

  const props = await query<{ id: number }>(
    'SELECT id FROM properties WHERE owner_id = ? AND archived = FALSE ORDER BY name ASC',
    [tenantId]
  );

  const beds = await query<{ status: BedStatus }>(
    `SELECT b.status
     FROM beds b
     JOIN rooms rm ON b.room_id = rm.id
     JOIN floors fl ON rm.floor_id = fl.id
     JOIN properties p ON fl.property_id = p.id
     WHERE p.owner_id = ? AND (? IS NULL OR fl.property_id = ?) AND b.archived = FALSE`,
    [tenantId, propertyId, propertyId]
  );

  const totalBeds = beds.length;
  const occupiedBeds = beds.filter((b) => b.status === BedStatus.OCCUPIED).length;
  const reservedBeds = beds.filter((b) => b.status === BedStatus.RESERVED).length;
  const vacantBeds = beds.filter((b) => b.status === BedStatus.AVAILABLE).length;
  const blockedBeds = beds.filter((b) => b.status === BedStatus.BLOCKED).length;

  const today = todayDate();
  const todayPlus2 = addDays(today, 2);

  const activeBookings = await query<{
    id: number;
    status: BookingStatus;
    expected_move_in_date: string | null;
    hold_until_date: string | null;
    overdue_arrival: number | boolean;
  }>(
    `SELECT b.id, b.status, b.expected_move_in_date, b.hold_until_date, b.overdue_arrival
     FROM bookings b
     JOIN residents r ON b.resident_id = r.id
     LEFT JOIN beds bed ON b.bed_id = bed.id
     LEFT JOIN rooms rm ON bed.room_id = rm.id
     LEFT JOIN floors fl ON rm.floor_id = fl.id
     WHERE r.owner_id = ? AND b.status IN (?, ?) AND (? IS NULL OR fl.property_id = ?)`,
    [tenantId, BookingStatus.BOOKED, BookingStatus.CONFIRMED, propertyId, propertyId]
  );

  const arrivingToday = activeBookings.filter(
    (b) => normalizeDateValue(b.expected_move_in_date) === today
  ).length;
  const overdueArrivals = activeBookings.filter((b) => {
    const exp = normalizeDateValue(b.expected_move_in_date);
    return Boolean(b.overdue_arrival) || (exp !== null && compareDates(exp, today) < 0);
  }).length;
  const holdsExpiring = activeBookings.filter((b) => {
    const hold = normalizeDateValue(b.hold_until_date);
    return b.status === BookingStatus.BOOKED && hold !== null && compareDates(hold, todayPlus2) <= 0;
  }).length;

  const allFilteredBookings = await query<{ id: number }>(
    `SELECT b.id
     FROM bookings b
     JOIN residents r ON b.resident_id = r.id
     LEFT JOIN beds bed ON b.bed_id = bed.id
     LEFT JOIN rooms rm ON bed.room_id = rm.id
     LEFT JOIN floors fl ON rm.floor_id = fl.id
     WHERE r.owner_id = ? AND (? IS NULL OR fl.property_id = ?)`,
    [tenantId, propertyId, propertyId]
  );
  let tokenHeld = 0;
  for (const bk of allFilteredBookings) {
    tokenHeld = addMoney(tokenHeld, await computeTokenHeld(Number(bk.id)));
  }

  const occupancyPercentage = totalBeds > 0 ? roundToOneDecimal((occupiedBeds * 100) / totalBeds) : 0;

  const monthInvoices = await query<{
    total_amount: string | number;
    paid_amount: string | number;
    balance_due: string | number;
    status: InvoiceStatus;
  }>(
    `SELECT i.total_amount, i.paid_amount, i.balance_due, i.status
     FROM invoices i
     JOIN properties p ON i.property_id = p.id
     WHERE p.owner_id = ? AND (? IS NULL OR i.property_id = ?) AND i.billing_month = ? AND i.status <> ?`,
    [tenantId, propertyId, propertyId, targetMonth, InvoiceStatus.VOID]
  );

  let rentBilled = 0;
  let rentCollected = 0;
  let pendingRent = 0;
  for (const inv of monthInvoices) {
    rentBilled = addMoney(rentBilled, inv.total_amount);
    rentCollected = addMoney(rentCollected, inv.paid_amount);
    pendingRent = addMoney(pendingRent, inv.balance_due);
  }

  const activeStays = await query<{ id: number }>(
    `SELECT s.id
     FROM stays s
     JOIN beds b ON s.bed_id = b.id
     JOIN rooms rm ON b.room_id = rm.id
     JOIN floors fl ON rm.floor_id = fl.id
     JOIN properties p ON fl.property_id = p.id
     WHERE p.owner_id = ? AND s.status = ? AND (? IS NULL OR fl.property_id = ?)`,
    [tenantId, StayStatus.ACTIVE, propertyId, propertyId]
  );
  let depositsHeld = 0;
  for (const s of activeStays) {
    depositsHeld = addMoney(depositsHeld, (await computeDepositBalances(Number(s.id))).currentBalance);
  }

  const monthExpensesRows = await query<{ amount: string | number }>(
    `SELECT e.amount
     FROM expenses e
     JOIN properties p ON e.property_id = p.id
     WHERE p.owner_id = ? AND (? IS NULL OR e.property_id = ?) AND e.expense_date >= ? AND e.expense_date <= ?`,
    [tenantId, propertyId, propertyId, yearMonthStart(targetMonth), yearMonthEnd(targetMonth)]
  );
  let monthlyExpenses = 0;
  for (const e of monthExpensesRows) monthlyExpenses = addMoney(monthlyExpenses, e.amount);

  const openTickets = await query<{ status: TicketStatus }>(
    `SELECT t.status
     FROM maintenance_tickets t
     JOIN properties p ON t.property_id = p.id
     WHERE p.owner_id = ? AND (? IS NULL OR t.property_id = ?)`,
    [tenantId, propertyId, propertyId]
  );
  const openComplaints = openTickets.filter(
    (t) => t.status === TicketStatus.OPEN || t.status === TicketStatus.IN_PROGRESS
  ).length;

  const allStays = await query<{
    move_in_date: string;
    move_out_date: string | null;
    property_id: number;
  }>(
    `SELECT s.move_in_date, s.move_out_date, fl.property_id
     FROM stays s
     JOIN beds b ON s.bed_id = b.id
     JOIN rooms rm ON b.room_id = rm.id
     JOIN floors fl ON rm.floor_id = fl.id
     JOIN properties p ON fl.property_id = p.id
     WHERE p.owner_id = ?`,
    [tenantId]
  );

  const monthlySeries: Record<string, unknown>[] = [];
  for (let i = 5; i >= 0; i--) {
    const ym = minusMonths(targetMonth, i);
    const mStart = yearMonthStart(ym);
    const mEnd = yearMonthEnd(ym);

    const invs = await query<{ total_amount: string | number; paid_amount: string | number }>(
      `SELECT i.total_amount, i.paid_amount
       FROM invoices i
       JOIN properties p ON i.property_id = p.id
       WHERE p.owner_id = ? AND (? IS NULL OR i.property_id = ?) AND i.billing_month = ? AND i.status <> ?`,
      [tenantId, propertyId, propertyId, ym, InvoiceStatus.VOID]
    );
    let billed = 0;
    let collected = 0;
    for (const inv of invs) {
      billed = addMoney(billed, inv.total_amount);
      collected = addMoney(collected, inv.paid_amount);
    }

    const exps = await query<{ amount: string | number }>(
      `SELECT e.amount
       FROM expenses e
       JOIN properties p ON e.property_id = p.id
       WHERE p.owner_id = ? AND (? IS NULL OR e.property_id = ?) AND e.expense_date >= ? AND e.expense_date <= ?`,
      [tenantId, propertyId, propertyId, mStart, mEnd]
    );
    let expTotal = 0;
    for (const e of exps) expTotal = addMoney(expTotal, e.amount);

    const activeInMonth = allStays.filter((s) => {
      if (propertyId !== null && Number(s.property_id) !== propertyId) return false;
      const mi = normalizeDateValue(s.move_in_date)!;
      const mo = normalizeDateValue(s.move_out_date);
      return compareDates(mi, mEnd) <= 0 && (mo === null || compareDates(mo, mStart) >= 0);
    }).length;

    const occ =
      totalBeds > 0
        ? roundToOneDecimal((Math.min(activeInMonth, totalBeds) * 100) / totalBeds)
        : 0;

    monthlySeries.push({
      month: ym,
      billed: scaleMoney(billed),
      collected: scaleMoney(collected),
      expenses: scaleMoney(expTotal),
      occupancyPct: occ,
    });
  }

  const methodMap: Record<string, number> = {};
  for (const pm of PAYMENT_METHOD_VALUES) methodMap[pm] = 0;

  const monthPayments = await query<{ payment_method: string; amount: string | number }>(
    `SELECT pay.payment_method, pay.amount
     FROM payments pay
     JOIN residents r ON pay.resident_id = r.id
     WHERE r.owner_id = ? AND pay.is_reversal = FALSE AND pay.status = ? AND pay.payment_date >= ? AND pay.payment_date <= ?`,
    [tenantId, PaymentStatus.COMPLETED, yearMonthStart(targetMonth), yearMonthEnd(targetMonth)]
  );
  for (const p of monthPayments) {
    methodMap[p.payment_method] = addMoney(methodMap[p.payment_method] ?? 0, p.amount);
  }

  const paymentMethodBreakdown = Object.entries(methodMap).map(([method, amount]) => ({
    method,
    amount: scaleMoney(amount),
  }));

  res.json({
    month: targetMonth,
    totalProperties: props.length,
    totalBeds,
    occupiedBeds,
    reservedBeds,
    vacantBeds,
    blockedBeds,
    arrivingToday,
    overdueArrivals,
    holdsExpiring,
    tokenHeld: scaleMoney(tokenHeld),
    occupancyPercentage,
    rentBilled: scaleMoney(rentBilled),
    rentCollected: scaleMoney(rentCollected),
    pendingRent: scaleMoney(pendingRent),
    securityDepositsHeld: scaleMoney(depositsHeld),
    monthlyExpenses: scaleMoney(monthlyExpenses),
    openComplaints,
    monthlySeries,
    paymentMethodBreakdown,
  });
}
