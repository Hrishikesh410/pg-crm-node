import { execute, query, queryOne, withTransaction, type DbClient } from '../db/pool.js';
import {
  BedStatus,
  BookingStatus,
  DepositTransactionType,
  PaymentMethod,
  ResidentStatus,
  StayStatus,
  TokenTransactionType,
} from '../models/enums.js';
import { ApiError } from '../utils/apiError.js';
import { compareDates, normalizeDateValue, todayDate } from '../utils/date.js';
import { addMoney, scaleMoney, subMoney } from '../utils/money.js';
import { computeTokenHeld, recordBookingHistory } from './bookingService.js';
import { sumPendingDuesForStay } from './invoiceService.js';

export interface MoveInRequest {
  residentId: number;
  bedId: number;
  moveInDate: string;
  monthlyRent: number;
  expectedDeposit: number;
  depositReceived?: number | null;
  depositMethod?: PaymentMethod | null;
  depositReference?: string | null;
  bookingId?: number | null;
}

export interface MoveOutPreview {
  stayId: number;
  residentName: string;
  bedLabel: string;
  roomNumber: string;
  propertyName: string;
  moveInDate: string;
  pendingRentDues: number;
  depositExpected: number;
  depositReceived: number;
  depositAlreadyDeducted: number;
  depositAlreadyRefunded: number;
  currentDepositBalance: number;
}

export interface MoveOutRequest {
  moveOutDate: string;
  checkoutReason: string;
  depositDeduction?: number | null;
  deductionReason?: string | null;
  refundMethod?: PaymentMethod | null;
  refundReference?: string | null;
  settlementNotes?: string | null;
}

export interface StayDto {
  id: number;
  residentId: number;
  residentName: string;
  residentMobile: string;
  bedId: number;
  bedLabel: string;
  roomId: number;
  roomNumber: string;
  floorId: number;
  floorName: string;
  propertyId: number;
  propertyName: string;
  moveInDate: string;
  expectedMoveOutDate: string | null;
  moveOutDate: string | null;
  checkoutReason: string | null;
  monthlyRent: number;
  expectedDeposit: number;
  status: StayStatus;
  finalRefundAmount: number | null;
  finalPayableAmount: number | null;
}

export interface DepositBalances {
  received: number;
  deducted: number;
  refunded: number;
  currentBalance: number;
}

interface StayDetailRow {
  id: number;
  resident_id: number;
  resident_name: string;
  resident_mobile: string;
  bed_id: number;
  bed_label: string;
  room_id: number;
  room_number: string;
  floor_id: number;
  floor_name: string;
  property_id: number;
  property_name: string;
  move_in_date: string;
  expected_move_out_date: string | null;
  move_out_date: string | null;
  checkout_reason: string | null;
  monthly_rent: string | number;
  expected_deposit: string | number;
  status: StayStatus;
  final_refund_amount: string | number | null;
  final_payable_amount: string | number | null;
}

const STAY_DETAIL_SELECT = `
  SELECT s.id, s.resident_id, r.full_name AS resident_name, r.mobile AS resident_mobile,
         b.id AS bed_id, b.bed_label, rm.id AS room_id, rm.room_number,
         fl.id AS floor_id, fl.name AS floor_name, p.id AS property_id, p.name AS property_name,
         s.move_in_date, s.expected_move_out_date, s.move_out_date, s.checkout_reason,
         s.monthly_rent, s.expected_deposit, s.status,
         s.final_refund_amount, s.final_payable_amount
  FROM stays s
  JOIN residents r ON s.resident_id = r.id
  JOIN beds b ON s.bed_id = b.id
  JOIN rooms rm ON b.room_id = rm.id
  JOIN floors fl ON rm.floor_id = fl.id
  JOIN properties p ON fl.property_id = p.id
`;

function toStayDto(s: StayDetailRow): StayDto {
  return {
    id: Number(s.id),
    residentId: Number(s.resident_id),
    residentName: s.resident_name,
    residentMobile: s.resident_mobile,
    bedId: Number(s.bed_id),
    bedLabel: s.bed_label,
    roomId: Number(s.room_id),
    roomNumber: s.room_number,
    floorId: Number(s.floor_id),
    floorName: s.floor_name,
    propertyId: Number(s.property_id),
    propertyName: s.property_name,
    moveInDate: normalizeDateValue(s.move_in_date)!,
    expectedMoveOutDate: normalizeDateValue(s.expected_move_out_date),
    moveOutDate: normalizeDateValue(s.move_out_date),
    checkoutReason: s.checkout_reason ?? null,
    monthlyRent: scaleMoney(s.monthly_rent),
    expectedDeposit: scaleMoney(s.expected_deposit),
    status: s.status,
    finalRefundAmount: s.final_refund_amount !== null && s.final_refund_amount !== undefined ? scaleMoney(s.final_refund_amount) : null,
    finalPayableAmount: s.final_payable_amount !== null && s.final_payable_amount !== undefined ? scaleMoney(s.final_payable_amount) : null,
  };
}

export interface ActiveStayLocation {
  stayId: number;
  propertyName: string;
  roomNumber: string;
  bedLabel: string;
}

export async function findActiveStayLocationForResident(
  residentId: number
): Promise<ActiveStayLocation | null> {
  const row = await queryOne<{
    id: number;
    property_name: string;
    room_number: string;
    bed_label: string;
  }>(
    `SELECT s.id, p.name AS property_name, rm.room_number, b.bed_label
     FROM stays s
     JOIN beds b ON s.bed_id = b.id
     JOIN rooms rm ON b.room_id = rm.id
     JOIN floors fl ON rm.floor_id = fl.id
     JOIN properties p ON fl.property_id = p.id
     WHERE s.resident_id = ? AND s.status = ?
     LIMIT 1`,
    [residentId, StayStatus.ACTIVE]
  );
  if (!row) return null;
  return {
    stayId: Number(row.id),
    propertyName: row.property_name,
    roomNumber: row.room_number,
    bedLabel: row.bed_label,
  };
}

export async function getStayById(stayId: number, conn?: DbClient): Promise<StayDto> {
  const row = await queryOne<StayDetailRow>(`${STAY_DETAIL_SELECT} WHERE s.id = ?`, [stayId], conn);
  if (!row) throw ApiError.notFound('Stay not found');
  return toStayDto(row);
}

export async function listStays(
  tenantId: number,
  status: StayStatus | null,
  propertyId: number | null
): Promise<StayDto[]> {
  if (status) {
    const rows = await query<StayDetailRow>(
      `${STAY_DETAIL_SELECT}
       WHERE p.owner_id = ? AND s.status = ? AND (? IS NULL OR p.id = ?)
       ORDER BY p.name ASC, fl.floor_number ASC, rm.room_number ASC, b.bed_label ASC`,
      [tenantId, status, propertyId, propertyId]
    );
    return rows.map(toStayDto);
  }
  const rows = await query<StayDetailRow>(
    `${STAY_DETAIL_SELECT}
     WHERE p.owner_id = ? AND (? IS NULL OR p.id = ?)
     ORDER BY s.move_in_date DESC`,
    [tenantId, propertyId, propertyId]
  );
  return rows.map(toStayDto);
}

export async function moveIn(req: MoveInRequest): Promise<StayDto> {
  return withTransaction(async (conn) => {
    const resident = await queryOne<{ id: number; full_name: string }>(
      'SELECT id, full_name FROM residents WHERE id = ?',
      [req.residentId],
      conn
    );
    if (!resident) throw ApiError.notFound('Resident not found');

    const existingResStay = await queryOne<{ id: number }>(
      'SELECT id FROM stays WHERE resident_id = ? AND status = ?',
      [req.residentId, StayStatus.ACTIVE],
      conn
    );
    if (existingResStay) {
      throw ApiError.conflict('Resident already has an active stay.');
    }

    const bed = await queryOne<{
      id: number;
      bed_label: string;
      status: BedStatus;
      archived: number | boolean;
    }>('SELECT id, bed_label, status, archived FROM beds WHERE id = ? FOR UPDATE', [req.bedId], conn);
    if (!bed) throw ApiError.notFound('Bed not found');

    if (Boolean(bed.archived)) {
      throw ApiError.badRequest('Cannot assign an archived bed.');
    }

    let linkedBooking: {
      id: number;
      booking_number: string;
      resident_id: number;
      bed_id: number | null;
      status: BookingStatus;
      token_method: PaymentMethod | null;
    } | null = null;

    if (req.bookingId) {
      linkedBooking = await queryOne(
        'SELECT id, booking_number, resident_id, bed_id, status, token_method FROM bookings WHERE id = ?',
        [req.bookingId],
        conn
      );
      if (!linkedBooking) throw ApiError.notFound('Booking not found');
      if (
        linkedBooking.status !== BookingStatus.BOOKED &&
        linkedBooking.status !== BookingStatus.CONFIRMED
      ) {
        throw ApiError.conflict(
          `Booking ${linkedBooking.booking_number} is not active (status: ${linkedBooking.status}).`
        );
      }
      if (
        Number(linkedBooking.resident_id) !== Number(resident.id) ||
        Number(linkedBooking.bed_id) !== Number(bed.id)
      ) {
        throw ApiError.badRequest('Booking does not match the selected resident and bed.');
      }
    }

    if (bed.status === BedStatus.RESERVED) {
      if (!linkedBooking) {
        throw ApiError.conflict(
          `Bed ${bed.bed_label} is RESERVED by a booking and cannot be assigned to another resident.`
        );
      }
    } else if (bed.status !== BedStatus.AVAILABLE) {
      throw ApiError.conflict(
        `Bed ${bed.bed_label} is not available (current status: ${bed.status}).`
      );
    }

    const existingBedStay = await queryOne<{ id: number }>(
      'SELECT id FROM stays WHERE bed_id = ? AND status = ?',
      [bed.id, StayStatus.ACTIVE],
      conn
    );
    if (existingBedStay) {
      throw ApiError.conflict('This bed already has an active resident assigned.');
    }

    await execute(
      'UPDATE beds SET status = ?, blocked_reason = NULL WHERE id = ?',
      [BedStatus.OCCUPIED, bed.id],
      conn
    );
    await execute(
      'UPDATE residents SET status = ? WHERE id = ?',
      [ResidentStatus.ACTIVE, resident.id],
      conn
    );

    const moveInDate = req.moveInDate || todayDate();
    const stayRes = await execute(
      `INSERT INTO stays (resident_id, bed_id, move_in_date, monthly_rent, expected_deposit, status, active_bed_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        resident.id,
        bed.id,
        moveInDate,
        scaleMoney(req.monthlyRent),
        scaleMoney(req.expectedDeposit),
        StayStatus.ACTIVE,
        bed.id,
      ],
      conn
    );
    const stayId = stayRes.insertId;

    if (linkedBooking) {
      const tokenHeld = await computeTokenHeld(linkedBooking.id, conn);
      if (tokenHeld > 0) {
        await execute(
          `INSERT INTO token_transactions (booking_id, resident_id, transaction_type, amount, transaction_date, reason)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            linkedBooking.id,
            resident.id,
            TokenTransactionType.ADJUSTED,
            tokenHeld,
            moveInDate,
            `Adjusted against security deposit on move-in (Stay #${stayId})`,
          ],
          conn
        );

        await execute(
          `INSERT INTO deposit_transactions (stay_id, resident_id, transaction_type, amount, transaction_date, payment_method, reference_number, reason)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            stayId,
            resident.id,
            DepositTransactionType.RECEIVED,
            tokenHeld,
            moveInDate,
            linkedBooking.token_method ?? PaymentMethod.UPI,
            linkedBooking.booking_number,
            `Booking token adjusted against security deposit (${linkedBooking.booking_number})`,
          ],
          conn
        );
      }

      await execute(
        'UPDATE bookings SET status = ?, active_booking_bed_id = NULL, overdue_arrival = FALSE WHERE id = ?',
        [BookingStatus.MOVED_IN, linkedBooking.id],
        conn
      );
      await recordBookingHistory(
        conn,
        linkedBooking.id,
        linkedBooking.status,
        BookingStatus.MOVED_IN,
        `Resident moved in (Stay #${stayId})`,
        'Owner'
      );
    }

    const depReceived = scaleMoney(req.depositReceived);
    if (depReceived > 0) {
      await execute(
        `INSERT INTO deposit_transactions (stay_id, resident_id, transaction_type, amount, transaction_date, payment_method, reference_number, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Security deposit received at move-in')`,
        [
          stayId,
          resident.id,
          DepositTransactionType.RECEIVED,
          depReceived,
          moveInDate,
          req.depositMethod ?? PaymentMethod.UPI,
          req.depositReference ?? null,
        ],
        conn
      );
    }

    return getStayById(stayId, conn);
  });
}

export async function giveNotice(stayId: number, expectedMoveOutDate: string | null): Promise<StayDto> {
  const stay = await queryOne<{ id: number; status: StayStatus; move_in_date: string }>(
    'SELECT id, status, move_in_date FROM stays WHERE id = ?',
    [stayId]
  );
  if (!stay) throw ApiError.notFound('Stay not found');
  if (stay.status !== StayStatus.ACTIVE) {
    throw ApiError.badRequest('Notice can only be recorded for an active stay.');
  }
  const moveIn = normalizeDateValue(stay.move_in_date)!;
  if (expectedMoveOutDate && compareDates(expectedMoveOutDate, moveIn) < 0) {
    throw ApiError.badRequest('Expected move-out date cannot be before move-in date.');
  }
  await execute('UPDATE stays SET expected_move_out_date = ? WHERE id = ?', [expectedMoveOutDate, stayId]);
  return getStayById(stayId);
}

export async function previewMoveOut(stayId: number): Promise<MoveOutPreview> {
  const stay = await queryOne<StayDetailRow>(`${STAY_DETAIL_SELECT} WHERE s.id = ?`, [stayId]);
  if (!stay) throw ApiError.notFound('Stay not found');
  if (stay.status !== StayStatus.ACTIVE) {
    throw ApiError.badRequest('Stay is already checked out.');
  }

  const pendingDues = await sumPendingDuesForStay(stayId);

  const bal = await computeDepositBalances(stayId);
  return {
    stayId: Number(stay.id),
    residentName: stay.resident_name,
    bedLabel: stay.bed_label,
    roomNumber: stay.room_number,
    propertyName: stay.property_name,
    moveInDate: normalizeDateValue(stay.move_in_date)!,
    pendingRentDues: scaleMoney(pendingDues),
    depositExpected: scaleMoney(stay.expected_deposit),
    depositReceived: bal.received,
    depositAlreadyDeducted: bal.deducted,
    depositAlreadyRefunded: bal.refunded,
    currentDepositBalance: bal.currentBalance,
  };
}

export async function moveOut(stayId: number, req: MoveOutRequest) {
  return withTransaction(async (conn) => {
    const stay = await queryOne<StayDetailRow>(`${STAY_DETAIL_SELECT} WHERE s.id = ?`, [stayId], conn);
    if (!stay) throw ApiError.notFound('Stay not found');
    if (stay.status !== StayStatus.ACTIVE) {
      throw ApiError.conflict('Stay is already checked out.');
    }

    const checkoutDate = req.moveOutDate || todayDate();
    const moveIn = normalizeDateValue(stay.move_in_date)!;
    if (compareDates(checkoutDate, moveIn) < 0) {
      throw ApiError.badRequest('Move-out date cannot be before move-in date.');
    }

    const pendingDues = await sumPendingDuesForStay(stayId, conn);

    const bal = await computeDepositBalances(stayId, conn);
    const extraDeduction = scaleMoney(req.depositDeduction);
    if (extraDeduction < 0) {
      throw ApiError.badRequest('Deposit deduction cannot be negative.');
    }

    if (extraDeduction > 0) {
      await execute(
        `INSERT INTO deposit_transactions (stay_id, resident_id, transaction_type, amount, transaction_date, reason)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          stayId,
          stay.resident_id,
          DepositTransactionType.DEDUCTION,
          extraDeduction,
          checkoutDate,
          req.deductionReason && req.deductionReason.trim() ? req.deductionReason : 'Checkout deduction',
        ],
        conn
      );
    }

    const totalDuesAndDeductions = addMoney(pendingDues, extraDeduction);
    const net = subMoney(bal.currentBalance, totalDuesAndDeductions);

    let finalRefund = 0;
    let finalPayable = 0;

    if (net >= 0) {
      finalRefund = scaleMoney(net);
      if (finalRefund > 0) {
        await execute(
          `INSERT INTO deposit_transactions (stay_id, resident_id, transaction_type, amount, transaction_date, payment_method, reference_number, reason)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Final checkout security deposit refund')`,
          [
            stayId,
            stay.resident_id,
            DepositTransactionType.REFUND,
            finalRefund,
            checkoutDate,
            req.refundMethod ?? PaymentMethod.BANK_TRANSFER,
            req.refundReference ?? null,
          ],
          conn
        );
      }
    } else {
      finalPayable = scaleMoney(Math.abs(net));
    }

    const bed = await queryOne<{ id: number; bed_label: string }>(
      'SELECT id, bed_label FROM beds WHERE id = ? FOR UPDATE',
      [stay.bed_id],
      conn
    );
    if (!bed) throw ApiError.notFound('Bed not found');
    await execute('UPDATE beds SET status = ? WHERE id = ?', [BedStatus.AVAILABLE, bed.id], conn);

    await execute(
      `UPDATE stays SET
         move_out_date = ?, checkout_reason = ?, settlement_notes = ?,
         final_refund_amount = ?, final_payable_amount = ?, status = ?, active_bed_id = NULL
       WHERE id = ?`,
      [
        checkoutDate,
        req.checkoutReason,
        req.settlementNotes ?? null,
        finalRefund,
        finalPayable,
        StayStatus.CHECKED_OUT,
        stayId,
      ],
      conn
    );

    await execute(
      'UPDATE residents SET status = ? WHERE id = ?',
      [ResidentStatus.CHECKED_OUT, stay.resident_id],
      conn
    );

    return {
      stayId: Number(stay.id),
      residentName: stay.resident_name,
      bedLabel: bed.bed_label,
      moveInDate: moveIn,
      moveOutDate: checkoutDate,
      checkoutReason: req.checkoutReason,
      pendingRentDues: scaleMoney(pendingDues),
      depositHeldBeforeCheckout: bal.currentBalance,
      checkoutDeduction: extraDeduction,
      finalRefundAmount: finalRefund,
      finalPayableAmount: finalPayable,
      status: StayStatus.CHECKED_OUT,
    };
  });
}

export async function computeDepositBalances(stayId: number, conn?: DbClient): Promise<DepositBalances> {
  const txs = await query<{ transaction_type: DepositTransactionType; amount: string | number }>(
    'SELECT transaction_type, amount FROM deposit_transactions WHERE stay_id = ? ORDER BY transaction_date ASC, id ASC',
    [stayId],
    conn
  );
  let received = 0;
  let deducted = 0;
  let refunded = 0;
  for (const tx of txs) {
    if (tx.transaction_type === DepositTransactionType.RECEIVED) {
      received = addMoney(received, tx.amount);
    } else if (tx.transaction_type === DepositTransactionType.DEDUCTION) {
      deducted = addMoney(deducted, tx.amount);
    } else if (tx.transaction_type === DepositTransactionType.REFUND) {
      refunded = addMoney(refunded, tx.amount);
    }
  }
  const currentBalance = subMoney(subMoney(received, deducted), refunded);
  return {
    received: scaleMoney(received),
    deducted: scaleMoney(deducted),
    refunded: scaleMoney(refunded),
    currentBalance: scaleMoney(currentBalance),
  };
}
