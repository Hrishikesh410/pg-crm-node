import type { Request, Response } from 'express';
import { query } from '../db/pool.js';
import { InvoiceStatus } from '../models/enums.js';
import { getTenantId } from '../middleware/security.js';
import * as bookingService from '../services/bookingService.js';
import * as depositService from '../services/depositService.js';
import * as electricityService from '../services/electricityService.js';
import * as maintenanceService from '../services/maintenanceService.js';
import * as propertyService from '../services/propertyService.js';
import * as stayService from '../services/stayService.js';
import { normalizeDateValue, yearMonthEnd, yearMonthStart } from '../utils/date.js';
import { scaleMoney } from '../utils/money.js';
import {
  assertPropertyOwnedByTenant,
  assertResidentOwnedByTenant,
} from '../utils/tenantGuard.js';
import { parseOptionalInt } from '../utils/validate.js';

function escapeCsv(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function buildRows(
  ownerId: number,
  type: string,
  propertyId: number | null,
  month: string | null,
  residentId: number | null
): Promise<Record<string, unknown>[]> {
  const normMonth = month && month.trim() ? month.trim() : null;

  switch (type) {
    case 'rent-collection': {
      const rows = await query<{
        invoice_number: string;
        billing_month: string;
        property_name: string;
        resident_name: string;
        rent_amount: string | number;
        electricity_amount: string | number;
        total_amount: string | number;
        paid_amount: string | number;
        balance_due: string | number;
        status: string;
      }>(
        `SELECT i.invoice_number, i.billing_month, p.name AS property_name, r.full_name AS resident_name,
                i.rent_amount, i.electricity_amount, i.total_amount, i.paid_amount, i.balance_due, i.status
         FROM invoices i
         JOIN properties p ON i.property_id = p.id
         JOIN residents r ON i.resident_id = r.id
         WHERE p.owner_id = ?
           AND i.status <> ?
           AND (? IS NULL OR i.property_id = ?)
           AND (? IS NULL OR i.resident_id = ?)
           AND (? IS NULL OR i.billing_month = ?)
         ORDER BY i.billing_month DESC, i.id DESC`,
        [ownerId, InvoiceStatus.VOID, propertyId, propertyId, residentId, residentId, normMonth, normMonth]
      );
      return rows.map((i) => ({
        Invoice: i.invoice_number,
        Month: i.billing_month,
        Property: i.property_name,
        Resident: i.resident_name,
        Rent: scaleMoney(i.rent_amount),
        Electricity: scaleMoney(i.electricity_amount),
        Total: scaleMoney(i.total_amount),
        Paid: scaleMoney(i.paid_amount),
        Balance: scaleMoney(i.balance_due),
        Status: i.status,
      }));
    }

    case 'pending-rent': {
      const rows = await query<{
        invoice_number: string;
        billing_month: string;
        property_name: string;
        resident_name: string;
        total_amount: string | number;
        paid_amount: string | number;
        balance_due: string | number;
        due_date: string;
        status: string;
      }>(
        `SELECT i.invoice_number, i.billing_month, p.name AS property_name, r.full_name AS resident_name,
                i.total_amount, i.paid_amount, i.balance_due, i.due_date, i.status
         FROM invoices i
         JOIN properties p ON i.property_id = p.id
         JOIN residents r ON i.resident_id = r.id
         WHERE p.owner_id = ?
           AND i.status <> ? AND i.balance_due > 0
           AND (? IS NULL OR i.property_id = ?)
           AND (? IS NULL OR i.resident_id = ?)
           AND (? IS NULL OR i.billing_month = ?)
         ORDER BY i.billing_month DESC, i.id DESC`,
        [ownerId, InvoiceStatus.VOID, propertyId, propertyId, residentId, residentId, normMonth, normMonth]
      );
      return rows.map((i) => ({
        Invoice: i.invoice_number,
        Month: i.billing_month,
        Property: i.property_name,
        Resident: i.resident_name,
        Total: scaleMoney(i.total_amount),
        Paid: scaleMoney(i.paid_amount),
        PendingDue: scaleMoney(i.balance_due),
        DueDate: normalizeDateValue(i.due_date) ?? '',
        Status: i.status,
      }));
    }

    case 'occupancy': {
      const props = await propertyService.listProperties(ownerId, false);
      return props
        .filter((p) => propertyId === null || p.id === propertyId)
        .map((p) => ({
          Property: p.name,
          City: p.city,
          TotalBeds: p.totalBeds,
          Occupied: p.occupiedBeds,
          Available: p.availableBeds,
          Blocked: p.blockedBeds,
          OccupancyPct: p.totalBeds > 0 ? `${((p.occupiedBeds * 100) / p.totalBeds).toFixed(1)}%` : '0.0%',
        }));
    }

    case 'expenses': {
      const fromDate = normMonth ? yearMonthStart(normMonth) : null;
      const toDate = normMonth ? yearMonthEnd(normMonth) : null;
      const rows = await query<{
        expense_date: string;
        property_name: string;
        category: string;
        description: string;
        amount: string | number;
        payment_method: string;
        is_adjustment: number | boolean;
      }>(
        `SELECT e.expense_date, p.name AS property_name, e.category, e.description,
                e.amount, e.payment_method, e.is_adjustment
         FROM expenses e
         JOIN properties p ON e.property_id = p.id
         WHERE p.owner_id = ?
           AND (? IS NULL OR e.property_id = ?)
           AND (? IS NULL OR e.expense_date >= ?)
           AND (? IS NULL OR e.expense_date <= ?)
         ORDER BY e.expense_date DESC, e.id DESC`,
        [ownerId, propertyId, propertyId, fromDate, fromDate, toDate, toDate]
      );
      return rows.map((e) => ({
        Date: normalizeDateValue(e.expense_date) ?? '',
        Property: e.property_name,
        Category: e.category,
        Description: e.description,
        Amount: scaleMoney(e.amount),
        Method: e.payment_method,
        IsAdjustment: Boolean(e.is_adjustment),
      }));
    }

    case 'payment-history': {
      const rows = await query<{
        receipt_number: string;
        payment_date: string;
        resident_name: string;
        amount: string | number;
        payment_method: string;
        reference_number: string | null;
        status: string;
        is_reversal: number | boolean;
        reversal_reason: string | null;
      }>(
        `SELECT p.receipt_number, p.payment_date, r.full_name AS resident_name, p.amount,
                p.payment_method, p.reference_number, p.status, p.is_reversal, p.reversal_reason
         FROM payments p
         JOIN residents r ON p.resident_id = r.id
         WHERE r.owner_id = ? AND (? IS NULL OR p.resident_id = ?)
         ORDER BY p.payment_date DESC, p.id DESC`,
        [ownerId, residentId, residentId]
      );
      return rows.map((p) => ({
        Receipt: p.receipt_number,
        Date: normalizeDateValue(p.payment_date) ?? '',
        Resident: p.resident_name,
        Amount: scaleMoney(p.amount),
        Method: p.payment_method,
        Reference: p.reference_number ?? '',
        Status: p.status,
        IsReversal: Boolean(p.is_reversal),
        ReversalReason: p.reversal_reason ?? '',
      }));
    }

    case 'security-deposits': {
      const list = await depositService.listDepositSummaries(ownerId, propertyId);
      return list.map((d) => ({
        Resident: d.residentName,
        Property: d.propertyName,
        RoomBed: d.bedLabel,
        StayStatus: d.stayStatus,
        Expected: d.expectedDeposit,
        Received: d.receivedAmount,
        Outstanding: d.outstandingAmount,
        Deductions: d.deductions,
        Refunds: d.refunds,
        CurrentBalance: d.currentBalance,
      }));
    }

    case 'electricity': {
      const list = await electricityService.listBills(ownerId, propertyId, normMonth);
      return list.map((e) => ({
        Month: e.billingMonth,
        Property: e.propertyName,
        Room: e.roomNumber,
        PrevReading: e.previousReading,
        CurrReading: e.currentReading,
        Units: e.unitsConsumed,
        Rate: e.ratePerUnit,
        TotalBill: e.totalAmount,
        BilledToInvoices: e.billedToInvoices,
      }));
    }

    case 'maintenance': {
      const list = await maintenanceService.listTickets(ownerId, propertyId, null, null, null);
      return list.map((t) => ({
        TicketId: t.id,
        Property: t.propertyName,
        Room: t.roomNumber ?? '',
        Title: t.title,
        Priority: t.priority,
        AssignedStaff: t.assignedStaff ?? '',
        Status: t.status,
        CreatedAt: t.createdAt ?? '',
      }));
    }

    case 'move-history': {
      const list = await stayService.listStays(ownerId, null, propertyId);
      return list.map((s) => ({
        Resident: s.residentName,
        Property: s.propertyName,
        Room: s.roomNumber,
        Bed: s.bedLabel,
        MoveInDate: s.moveInDate,
        MoveOutDate: s.moveOutDate ?? '',
        MonthlyRent: s.monthlyRent,
        Status: s.status,
        CheckoutReason: s.checkoutReason ?? '',
        FinalRefund: s.finalRefundAmount ?? '',
        FinalPayable: s.finalPayableAmount ?? '',
      }));
    }

    case 'bookings': {
      const list = await bookingService.listBookings(ownerId, propertyId, null, null);
      return list.map((b) => ({
        BookingNo: b.bookingNumber,
        Resident: b.residentName,
        Mobile: b.residentMobile,
        Property: b.propertyName ?? '',
        Room: b.roomNumber ?? '',
        Bed: b.bedLabel ?? '',
        BookedOn: b.bookedOn,
        ExpectedMoveIn: b.expectedMoveInDate ?? '',
        HoldUntil: b.holdUntilDate ?? '',
        Rent: b.monthlyRent ?? '',
        Deposit: b.expectedDeposit,
        Token: b.tokenAmount,
        TokenHeld: b.tokenHeld,
        Source: b.source ?? '',
        Status: b.status,
        Overdue: b.overdueArrival,
      }));
    }

    default:
      return [];
  }
}

export async function getReport(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const propertyId = parseOptionalInt(req.query.propertyId);
  const residentId = parseOptionalInt(req.query.residentId);
  if (propertyId !== null) await assertPropertyOwnedByTenant(tenantId, propertyId);
  if (residentId !== null) await assertResidentOwnedByTenant(tenantId, residentId);
  const month = typeof req.query.month === 'string' ? req.query.month : null;
  res.json(await buildRows(tenantId, String(req.params.type), propertyId, month, residentId));
}

export async function exportCsv(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const type = String(req.params.type);
  const propertyId = parseOptionalInt(req.query.propertyId);
  const residentId = parseOptionalInt(req.query.residentId);
  if (propertyId !== null) await assertPropertyOwnedByTenant(tenantId, propertyId);
  if (residentId !== null) await assertResidentOwnedByTenant(tenantId, residentId);
  const month = typeof req.query.month === 'string' ? req.query.month : null;
  const rows = await buildRows(tenantId, type, propertyId, month, residentId);

  let csv = '';
  if (rows.length > 0) {
    const headers = Object.keys(rows[0]);
    csv += `${headers.join(',')}\n`;
    for (const row of rows) {
      csv += `${headers.map((h) => escapeCsv(row[h])).join(',')}\n`;
    }
  }

  res.setHeader('Content-Disposition', `attachment; filename="pgcrm-${type}.csv"`);
  res.setHeader('Content-Type', 'text/csv; charset=UTF-8');
  res.send(csv);
}
