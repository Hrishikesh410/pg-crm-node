import { execute, query, queryOne, withTransaction, type DbClient } from '../db/pool.js';
import {
  BedStatus,
  BookingCancelRefundMode,
  BookingStatus,
  DocumentVerificationStatus,
  PaymentMethod,
  ResidentStatus,
  TokenTransactionType,
} from '../models/enums.js';
import { ApiError } from '../utils/apiError.js';
import { compareDates, normalizeDateValue, normalizeTimestamp, todayDate } from '../utils/date.js';
import { addMoney, formatMoney, scaleMoney, subMoney } from '../utils/money.js';

const ACTIVE_HOLD_STATUSES: BookingStatus[] = [BookingStatus.BOOKED, BookingStatus.CONFIRMED];

export interface CreateBookingCmd {
  residentId?: number | null;
  fullName?: string | null;
  mobile?: string | null;
  bedId?: number | null;
  expectedMoveInDate?: string | null;
  holdUntilDate?: string | null;
  monthlyRent?: number | null;
  expectedDeposit?: number | null;
  tokenAmount?: number | null;
  tokenMethod?: PaymentMethod | null;
  tokenReference?: string | null;
  source?: string | null;
  notes?: string | null;
  enquiryOnly?: boolean;
}

export interface UpdateBookingCmd {
  fullName?: string | null;
  mobile?: string | null;
  bedId?: number | null;
  expectedMoveInDate?: string | null;
  holdUntilDate?: string | null;
  monthlyRent?: number | null;
  expectedDeposit?: number | null;
  source?: string | null;
  notes?: string | null;
}

export interface CancelBookingCmd {
  refundMode: BookingCancelRefundMode;
  partialRefundAmount?: number | null;
  refundMethod?: PaymentMethod | null;
  referenceNumber?: string | null;
  reason: string;
}

export interface CancelPreviewDto {
  bookingId: number;
  bookingNumber: string;
  tokenHeld: number;
  refundAmount: number;
  forfeitAmount: number;
  refundMode: BookingCancelRefundMode;
}

export interface BookingDto {
  id: number;
  bookingNumber: string;
  residentId: number;
  residentName: string;
  residentMobile: string;
  bedId: number | null;
  bedLabel: string | null;
  roomId: number | null;
  roomNumber: string | null;
  propertyId: number | null;
  propertyName: string | null;
  bookedOn: string;
  expectedMoveInDate: string | null;
  holdUntilDate: string | null;
  monthlyRent: number | null;
  expectedDeposit: number;
  tokenAmount: number;
  tokenHeld: number;
  tokenMethod: PaymentMethod | null;
  source: string | null;
  notes: string | null;
  status: BookingStatus;
  overdueArrival: boolean;
  statusHistory: Record<string, unknown>[];
  tokenLedger: Record<string, unknown>[];
}

interface BookingDetailRow {
  id: number;
  booking_number: string;
  resident_id: number;
  resident_name: string;
  resident_mobile: string;
  bed_id: number | null;
  bed_label: string | null;
  room_id: number | null;
  room_number: string | null;
  property_id: number | null;
  property_name: string | null;
  booked_on: string;
  expected_move_in_date: string | null;
  hold_until_date: string | null;
  monthly_rent: string | number | null;
  expected_deposit: string | number;
  token_amount: string | number;
  token_method: PaymentMethod | null;
  source: string | null;
  notes: string | null;
  status: BookingStatus;
  overdue_arrival: number | boolean;
}

const BOOKING_DETAIL_SELECT = `
  SELECT b.id, b.booking_number, b.resident_id, r.full_name AS resident_name, r.mobile AS resident_mobile,
         b.bed_id, bed.bed_label, rm.id AS room_id, rm.room_number,
         p.id AS property_id, p.name AS property_name,
         b.booked_on, b.expected_move_in_date, b.hold_until_date,
         b.monthly_rent, b.expected_deposit, b.token_amount, b.token_method,
         b.source, b.notes, b.status, b.overdue_arrival
  FROM bookings b
  JOIN residents r ON b.resident_id = r.id
  LEFT JOIN beds bed ON b.bed_id = bed.id
  LEFT JOIN rooms rm ON bed.room_id = rm.id
  LEFT JOIN floors fl ON rm.floor_id = fl.id
  LEFT JOIN properties p ON fl.property_id = p.id
`;

export async function recordBookingHistory(
  conn: DbClient,
  bookingId: number,
  fromStatus: BookingStatus | null,
  toStatus: BookingStatus,
  remarks: string,
  changedBy: string
): Promise<void> {
  await execute(
    `INSERT INTO booking_status_history (booking_id, from_status, to_status, remarks, changed_by)
     VALUES (?, ?, ?, ?, ?)`,
    [bookingId, fromStatus, toStatus, remarks, changedBy],
    conn
  );
}

async function releaseReservedBedIfNeeded(conn: DbClient, bedId: number | null): Promise<string | null> {
  if (bedId === null) return null;
  const bed = await queryOne<{ id: number; bed_label: string; status: BedStatus }>(
    'SELECT id, bed_label, status FROM beds WHERE id = ? FOR UPDATE',
    [bedId],
    conn
  );
  if (!bed) return null;
  if (bed.status === BedStatus.RESERVED) {
    await execute('UPDATE beds SET status = ? WHERE id = ?', [BedStatus.AVAILABLE, bed.id], conn);
  }
  return bed.bed_label;
}

export async function computeTokenHeld(bookingId: number, conn?: DbClient): Promise<number> {
  const txs = await query<{ transaction_type: TokenTransactionType; amount: string | number }>(
    'SELECT transaction_type, amount FROM token_transactions WHERE booking_id = ? ORDER BY transaction_date ASC, id ASC',
    [bookingId],
    conn
  );
  let held = 0;
  for (const tx of txs) {
    if (tx.transaction_type === TokenTransactionType.RECEIPT) {
      held = addMoney(held, tx.amount);
    } else {
      held = subMoney(held, tx.amount);
    }
  }
  return held < 0 ? 0 : scaleMoney(held);
}

async function toBookingDto(b: BookingDetailRow, conn?: DbClient): Promise<BookingDto> {
  const histRows = await query<{
    id: number;
    from_status: string | null;
    to_status: string;
    remarks: string | null;
    changed_by: string | null;
    created_at: Date | string;
  }>('SELECT * FROM booking_status_history WHERE booking_id = ? ORDER BY created_at ASC, id ASC', [b.id], conn);

  const ledgerRows = await query<{
    id: number;
    transaction_type: string;
    amount: string | number;
    transaction_date: string;
    payment_method: string | null;
    reference_number: string | null;
    reason: string | null;
  }>('SELECT * FROM token_transactions WHERE booking_id = ? ORDER BY transaction_date ASC, id ASC', [b.id], conn);

  const tokenHeld = await computeTokenHeld(b.id, conn);

  return {
    id: Number(b.id),
    bookingNumber: b.booking_number,
    residentId: Number(b.resident_id),
    residentName: b.resident_name,
    residentMobile: b.resident_mobile,
    bedId: b.bed_id !== null ? Number(b.bed_id) : null,
    bedLabel: b.bed_label ?? null,
    roomId: b.room_id !== null ? Number(b.room_id) : null,
    roomNumber: b.room_number ?? null,
    propertyId: b.property_id !== null ? Number(b.property_id) : null,
    propertyName: b.property_name ?? null,
    bookedOn: normalizeDateValue(b.booked_on)!,
    expectedMoveInDate: normalizeDateValue(b.expected_move_in_date),
    holdUntilDate: normalizeDateValue(b.hold_until_date),
    monthlyRent: b.monthly_rent !== null && b.monthly_rent !== undefined ? scaleMoney(b.monthly_rent) : null,
    expectedDeposit: scaleMoney(b.expected_deposit),
    tokenAmount: scaleMoney(b.token_amount),
    tokenHeld,
    tokenMethod: b.token_method ?? null,
    source: b.source ?? null,
    notes: b.notes ?? null,
    status: b.status,
    overdueArrival: Boolean(b.overdue_arrival),
    statusHistory: histRows.map((h) => ({
      id: Number(h.id),
      fromStatus: h.from_status ?? null,
      toStatus: h.to_status,
      remarks: h.remarks ?? null,
      changedBy: h.changed_by ?? null,
      createdAt: normalizeTimestamp(h.created_at),
    })),
    tokenLedger: ledgerRows.map((tx) => ({
      id: Number(tx.id),
      transactionType: tx.transaction_type,
      amount: scaleMoney(tx.amount),
      transactionDate: normalizeDateValue(tx.transaction_date),
      paymentMethod: tx.payment_method ?? null,
      referenceNumber: tx.reference_number ?? null,
      reason: tx.reason ?? null,
    })),
  };
}

async function generateUniqueBookingNumber(conn: DbClient): Promise<string> {
  const countRow = await queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM bookings', [], conn);
  let seq = Number(countRow?.cnt ?? 0) + 1;
  let candidate = `BK-${String(seq).padStart(4, '0')}`;
  while (await queryOne('SELECT id FROM bookings WHERE booking_number = ?', [candidate], conn)) {
    seq++;
    candidate = `BK-${String(seq).padStart(4, '0')}`;
  }
  return candidate;
}

export async function listBookings(
  tenantId: number,
  propertyId: number | null,
  status: BookingStatus | null,
  q: string | null
): Promise<BookingDto[]> {
  const search = q && q.trim() ? `%${q.trim().toLowerCase()}%` : null;
  const rows = await query<BookingDetailRow>(
    `${BOOKING_DETAIL_SELECT}
     WHERE r.owner_id = ?
       AND (? IS NULL OR p.id = ?)
       AND (? IS NULL OR b.status = ?)
       AND (? IS NULL OR LOWER(b.booking_number) LIKE ?
            OR LOWER(r.full_name) LIKE ?
            OR LOWER(r.mobile) LIKE ?
            OR LOWER(COALESCE(bed.bed_label, '')) LIKE ?)
     ORDER BY b.created_at DESC, b.id DESC`,
    [tenantId, propertyId, propertyId, status, status, search, search, search, search, search]
  );
  return Promise.all(rows.map((r) => toBookingDto(r)));
}

export async function getBooking(id: number, conn?: DbClient): Promise<BookingDto> {
  const row = await queryOne<BookingDetailRow>(`${BOOKING_DETAIL_SELECT} WHERE b.id = ?`, [id], conn);
  if (!row) throw ApiError.notFound('Booking not found');
  return toBookingDto(row, conn);
}

export async function createBooking(
  ownerId: number,
  actorName: string,
  cmd: CreateBookingCmd
): Promise<BookingDto> {
  const today = todayDate();
  if (cmd.expectedMoveInDate && compareDates(cmd.expectedMoveInDate, today) < 0) {
    throw ApiError.badRequest('Expected move-in date cannot be in the past.');
  }
  const holdUntil = cmd.holdUntilDate ?? cmd.expectedMoveInDate ?? null;
  if (holdUntil && compareDates(holdUntil, today) < 0) {
    throw ApiError.badRequest('Hold-until date cannot be in the past.');
  }

  return withTransaction(async (conn) => {
    let residentId: number;
    if (cmd.residentId) {
      const existing = await queryOne<{ id: number }>(
        'SELECT id FROM residents WHERE id = ?',
        [cmd.residentId],
        conn
      );
      if (!existing) throw ApiError.notFound('Resident not found');
      residentId = Number(existing.id);
    } else {
      if (!cmd.fullName?.trim() || !cmd.mobile?.trim()) {
        throw ApiError.badRequest('Full name and mobile number are required.');
      }
      const cleanMobile = cmd.mobile.trim();
      const dup = await queryOne<{ id: number; full_name: string }>(
        'SELECT id, full_name FROM residents WHERE owner_id = ? AND mobile = ?',
        [ownerId, cleanMobile],
        conn
      );
      if (dup) {
        throw ApiError.conflict(`This person already exists. Use their profile (${dup.full_name}).`);
      }
      const created = await execute(
        `INSERT INTO residents (owner_id, full_name, mobile, status, document_verification_status)
         VALUES (?, ?, ?, ?, ?)`,
        [ownerId, cmd.fullName.trim(), cleanMobile, ResidentStatus.PROSPECT, DocumentVerificationStatus.PENDING],
        conn
      );
      residentId = created.insertId;
    }

    let bed: { id: number; bed_label: string; status: BedStatus; archived: number | boolean; base_rent: string | number } | null = null;
    if (cmd.bedId) {
      bed = await queryOne(
        `SELECT b.id, b.bed_label, b.status, b.archived, rm.base_rent
         FROM beds b JOIN rooms rm ON b.room_id = rm.id
         WHERE b.id = ? FOR UPDATE`,
        [cmd.bedId],
        conn
      );
      if (!bed) throw ApiError.notFound('Bed not found');
      if (Boolean(bed.archived)) throw ApiError.badRequest('Archived beds cannot be booked.');
      if (bed.status === BedStatus.BLOCKED) throw ApiError.conflict('Blocked beds cannot be booked.');
      if (!cmd.enquiryOnly) {
        if (bed.status !== BedStatus.AVAILABLE) {
          throw ApiError.conflict(
            `Bed ${bed.bed_label} is not available for booking (current status: ${bed.status}).`
          );
        }
        const existingBk = await queryOne(
          'SELECT id FROM bookings WHERE bed_id = ? AND status IN (?, ?)',
          [bed.id, BookingStatus.BOOKED, BookingStatus.CONFIRMED],
          conn
        );
        if (existingBk) {
          throw ApiError.conflict(`Bed ${bed.bed_label} already has an active booking.`);
        }
      }
    }

    const tokenAmt = scaleMoney(cmd.tokenAmount);
    if (tokenAmt < 0) throw ApiError.badRequest('Token amount cannot be negative.');

    const effectiveRent =
      cmd.monthlyRent && cmd.monthlyRent > 0
        ? scaleMoney(cmd.monthlyRent)
        : bed
          ? scaleMoney(bed.base_rent)
          : null;
    const effectiveDeposit =
      cmd.expectedDeposit !== undefined && cmd.expectedDeposit !== null
        ? scaleMoney(cmd.expectedDeposit)
        : effectiveRent !== null
          ? scaleMoney(effectiveRent * 2)
          : 0;

    const reserveBed = !cmd.enquiryOnly && bed !== null;
    const initialStatus = reserveBed ? BookingStatus.BOOKED : BookingStatus.ENQUIRY;
    const bookingNumber = await generateUniqueBookingNumber(conn);

    if (reserveBed && bed) {
      await execute('UPDATE beds SET status = ? WHERE id = ?', [BedStatus.RESERVED, bed.id], conn);
    }

    const bkRes = await execute(
      `INSERT INTO bookings (
         booking_number, resident_id, bed_id, active_booking_bed_id, booked_on,
         expected_move_in_date, hold_until_date, monthly_rent, expected_deposit,
         token_amount, token_method, source, notes, status, overdue_arrival
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, FALSE)`,
      [
        bookingNumber,
        residentId,
        bed ? bed.id : null,
        reserveBed && bed ? bed.id : null,
        today,
        cmd.expectedMoveInDate ?? null,
        holdUntil,
        effectiveRent,
        effectiveDeposit,
        tokenAmt,
        cmd.tokenMethod ?? null,
        cmd.source ?? null,
        cmd.notes ?? null,
        initialStatus,
      ],
      conn
    );
    const bookingId = bkRes.insertId;

    await recordBookingHistory(
      conn,
      bookingId,
      null,
      initialStatus,
      reserveBed ? 'Bed reserved via booking' : 'Booking saved without bed assignment yet',
      actorName
    );

    if (tokenAmt > 0) {
      await execute(
        `INSERT INTO token_transactions (booking_id, resident_id, transaction_type, amount, transaction_date, payment_method, reference_number, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          bookingId,
          residentId,
          TokenTransactionType.RECEIPT,
          tokenAmt,
          today,
          cmd.tokenMethod ?? PaymentMethod.UPI,
          cmd.tokenReference ?? null,
          `Booking token received (${bookingNumber})`,
        ],
        conn
      );
    }

    return getBooking(bookingId, conn);
  });
}

export async function updateBooking(
  id: number,
  actorName: string,
  cmd: UpdateBookingCmd
): Promise<BookingDto> {
  return withTransaction(async (conn) => {
    const b = await queryOne<{
      id: number;
      resident_id: number;
      bed_id: number | null;
      status: BookingStatus;
      monthly_rent: string | number | null;
      expected_deposit: string | number;
      source: string | null;
      notes: string | null;
    }>('SELECT * FROM bookings WHERE id = ?', [id], conn);
    if (!b) throw ApiError.notFound('Booking not found');
    if (b.status === BookingStatus.MOVED_IN || b.status === BookingStatus.CANCELLED) {
      throw ApiError.badRequest('Closed bookings cannot be edited.');
    }

    const resRow = await queryOne<{ id: number; owner_id: number; full_name: string; mobile: string }>(
      'SELECT id, owner_id, full_name, mobile FROM residents WHERE id = ?',
      [b.resident_id],
      conn
    );
    if (!resRow) throw ApiError.notFound('Resident not found');

    let nextFullName = resRow.full_name;
    let nextMobile = resRow.mobile;
    if (cmd.fullName && cmd.fullName.trim()) {
      nextFullName = cmd.fullName.trim();
    }
    if (cmd.mobile && cmd.mobile.trim()) {
      const newMob = cmd.mobile.trim();
      if (newMob !== resRow.mobile) {
        const dup = await queryOne<{ id: number }>(
          'SELECT id FROM residents WHERE owner_id = ? AND mobile = ?',
          [resRow.owner_id, newMob],
          conn
        );
        if (dup && Number(dup.id) !== Number(resRow.id)) {
          throw ApiError.conflict(`Another resident already uses mobile ${newMob}`);
        }
        nextMobile = newMob;
      }
    }
    await execute(
      'UPDATE residents SET full_name = ?, mobile = ? WHERE id = ?',
      [nextFullName, nextMobile, resRow.id],
      conn
    );

    const currentBedId = b.bed_id !== null ? Number(b.bed_id) : null;
    let nextBedId = currentBedId;
    let nextActiveBookingBedId: number | null =
      ACTIVE_HOLD_STATUSES.includes(b.status) ? currentBedId : null;
    let nextStatus = b.status;
    let newBedBaseRent: number | null = null;

    if (cmd.bedId !== undefined && cmd.bedId !== null && cmd.bedId !== currentBedId) {
      await releaseReservedBedIfNeeded(conn, currentBedId);
      const newBed = await queryOne<{
        id: number;
        bed_label: string;
        status: BedStatus;
        archived: number | boolean;
        base_rent: string | number;
      }>(
        `SELECT b.id, b.bed_label, b.status, b.archived, rm.base_rent
         FROM beds b JOIN rooms rm ON b.room_id = rm.id
         WHERE b.id = ? FOR UPDATE`,
        [cmd.bedId],
        conn
      );
      if (!newBed) throw ApiError.notFound('Selected bed not found');
      if (Boolean(newBed.archived) || newBed.status !== BedStatus.AVAILABLE) {
        throw ApiError.conflict(`Bed ${newBed.bed_label} is not available.`);
      }
      await execute('UPDATE beds SET status = ? WHERE id = ?', [BedStatus.RESERVED, newBed.id], conn);
      nextBedId = Number(newBed.id);
      nextActiveBookingBedId = Number(newBed.id);
      newBedBaseRent = scaleMoney(newBed.base_rent);
      if (nextStatus === BookingStatus.ENQUIRY) {
        nextStatus = BookingStatus.BOOKED;
      }
    } else if (cmd.bedId === null && currentBedId !== null) {
      await releaseReservedBedIfNeeded(conn, currentBedId);
      nextBedId = null;
      nextActiveBookingBedId = null;
      if (nextStatus === BookingStatus.BOOKED) {
        nextStatus = BookingStatus.ENQUIRY;
      }
    }

    let nextRent = b.monthly_rent !== null ? scaleMoney(b.monthly_rent) : null;
    if (cmd.monthlyRent && cmd.monthlyRent > 0) {
      nextRent = scaleMoney(cmd.monthlyRent);
    } else if (nextBedId !== null && nextRent === null && newBedBaseRent !== null) {
      nextRent = newBedBaseRent;
    }

    const nextDeposit =
      cmd.expectedDeposit !== undefined && cmd.expectedDeposit !== null && cmd.expectedDeposit >= 0
        ? scaleMoney(cmd.expectedDeposit)
        : scaleMoney(b.expected_deposit);

    const nextMoveIn = cmd.expectedMoveInDate ?? null;
    const nextHoldUntil = cmd.holdUntilDate ?? cmd.expectedMoveInDate ?? null;
    const nextSource = cmd.source !== undefined ? (cmd.source ? cmd.source.trim() : null) : b.source;
    const nextNotes = cmd.notes !== undefined ? (cmd.notes ? cmd.notes.trim() : null) : b.notes;

    await execute(
      `UPDATE bookings SET
         bed_id = ?, active_booking_bed_id = ?, status = ?,
         expected_move_in_date = ?, hold_until_date = ?,
         monthly_rent = ?, expected_deposit = ?, source = ?, notes = ?, overdue_arrival = FALSE
       WHERE id = ?`,
      [
        nextBedId,
        nextActiveBookingBedId,
        nextStatus,
        nextMoveIn,
        nextHoldUntil,
        nextRent,
        nextDeposit,
        nextSource,
        nextNotes,
        id,
      ],
      conn
    );

    await recordBookingHistory(conn, id, nextStatus, nextStatus, 'Booking details updated', actorName);

    return getBooking(id, conn);
  });
}

export async function confirmBooking(
  id: number,
  actorName: string,
  remarks?: string | null
): Promise<BookingDto> {
  return withTransaction(async (conn) => {
    const b = await queryOne<{ id: number; status: BookingStatus; bed_id: number | null }>(
      'SELECT id, status, bed_id FROM bookings WHERE id = ?',
      [id],
      conn
    );
    if (!b) throw ApiError.notFound('Booking not found');
    if (b.status !== BookingStatus.BOOKED && b.status !== BookingStatus.ENQUIRY) {
      throw ApiError.badRequest('Only ENQUIRY or BOOKED entries can be confirmed.');
    }
    if (!b.bed_id) {
      throw ApiError.badRequest('Please assign a bed to this booking first using Change Bed.');
    }

    const bed = await queryOne<{ id: number; bed_label: string; status: BedStatus }>(
      'SELECT id, bed_label, status FROM beds WHERE id = ? FOR UPDATE',
      [b.bed_id],
      conn
    );
    if (!bed) throw ApiError.notFound('Bed not found');

    if (b.status === BookingStatus.ENQUIRY) {
      if (bed.status !== BedStatus.AVAILABLE) {
        throw ApiError.conflict(`Bed ${bed.bed_label} is no longer available.`);
      }
      await execute('UPDATE beds SET status = ? WHERE id = ?', [BedStatus.RESERVED, bed.id], conn);
    }

    await execute(
      'UPDATE bookings SET status = ?, active_booking_bed_id = ? WHERE id = ?',
      [BookingStatus.CONFIRMED, bed.id, id],
      conn
    );
    await recordBookingHistory(
      conn,
      id,
      b.status,
      BookingStatus.CONFIRMED,
      remarks && remarks.trim() ? remarks : 'Booking confirmed',
      actorName
    );

    return getBooking(id, conn);
  });
}

export async function rescheduleBooking(
  id: number,
  actorName: string,
  newMoveInDate: string,
  newHoldUntilDate?: string | null,
  remarks?: string | null
): Promise<BookingDto> {
  if (!newMoveInDate || compareDates(newMoveInDate, todayDate()) < 0) {
    throw ApiError.badRequest('New move-in date cannot be in the past.');
  }
  return withTransaction(async (conn) => {
    const b = await queryOne<{ id: number; status: BookingStatus; hold_until_date: string | null }>(
      'SELECT id, status, hold_until_date FROM bookings WHERE id = ?',
      [id],
      conn
    );
    if (!b) throw ApiError.notFound('Booking not found');
    if (!ACTIVE_HOLD_STATUSES.includes(b.status) && b.status !== BookingStatus.ENQUIRY) {
      throw ApiError.badRequest('Cannot reschedule a closed booking.');
    }

    const holdUntil = newHoldUntilDate ?? normalizeDateValue(b.hold_until_date);
    await execute(
      'UPDATE bookings SET expected_move_in_date = ?, hold_until_date = ?, overdue_arrival = FALSE WHERE id = ?',
      [newMoveInDate, holdUntil, id],
      conn
    );
    await recordBookingHistory(
      conn,
      id,
      b.status,
      b.status,
      `Rescheduled move-in to ${newMoveInDate}${remarks && remarks.trim() ? ` — ${remarks}` : ''}`,
      actorName
    );

    return getBooking(id, conn);
  });
}

export async function extendHold(
  id: number,
  actorName: string,
  newHoldUntilDate: string,
  remarks?: string | null
): Promise<BookingDto> {
  if (!newHoldUntilDate || compareDates(newHoldUntilDate, todayDate()) < 0) {
    throw ApiError.badRequest('Hold-until date cannot be in the past.');
  }
  return withTransaction(async (conn) => {
    const b = await queryOne<{ id: number; status: BookingStatus }>(
      'SELECT id, status FROM bookings WHERE id = ?',
      [id],
      conn
    );
    if (!b) throw ApiError.notFound('Booking not found');
    if (!ACTIVE_HOLD_STATUSES.includes(b.status)) {
      throw ApiError.badRequest('Only active bookings can have their hold extended.');
    }

    await execute('UPDATE bookings SET hold_until_date = ? WHERE id = ?', [newHoldUntilDate, id], conn);
    await recordBookingHistory(
      conn,
      id,
      b.status,
      b.status,
      `Hold extended until ${newHoldUntilDate}${remarks && remarks.trim() ? ` — ${remarks}` : ''}`,
      actorName
    );

    return getBooking(id, conn);
  });
}

export async function changeBed(
  id: number,
  actorName: string,
  newBedId: number,
  remarks?: string | null
): Promise<BookingDto> {
  return withTransaction(async (conn) => {
    const b = await queryOne<{
      id: number;
      status: BookingStatus;
      bed_id: number | null;
      monthly_rent: string | number | null;
    }>('SELECT id, status, bed_id, monthly_rent FROM bookings WHERE id = ?', [id], conn);
    if (!b) throw ApiError.notFound('Booking not found');
    if (!ACTIVE_HOLD_STATUSES.includes(b.status) && b.status !== BookingStatus.ENQUIRY) {
      throw ApiError.badRequest('Can only assign or change bed for ENQUIRY, BOOKED, or CONFIRMED bookings.');
    }

    const oldLabel = (await releaseReservedBedIfNeeded(conn, b.bed_id)) ?? 'Unassigned';

    const newBed = await queryOne<{
      id: number;
      bed_label: string;
      status: BedStatus;
      archived: number | boolean;
      base_rent: string | number;
    }>(
      `SELECT b.id, b.bed_label, b.status, b.archived, rm.base_rent
       FROM beds b JOIN rooms rm ON b.room_id = rm.id
       WHERE b.id = ? FOR UPDATE`,
      [newBedId],
      conn
    );
    if (!newBed) throw ApiError.notFound('Target bed not found');
    if (newBed.status !== BedStatus.AVAILABLE || Boolean(newBed.archived)) {
      throw ApiError.conflict(`Target bed ${newBed.bed_label} is not available.`);
    }

    await execute('UPDATE beds SET status = ? WHERE id = ?', [BedStatus.RESERVED, newBed.id], conn);

    const nextStatus = b.status === BookingStatus.ENQUIRY ? BookingStatus.BOOKED : b.status;
    const nextRent = b.monthly_rent !== null ? scaleMoney(b.monthly_rent) : scaleMoney(newBed.base_rent);

    await execute(
      'UPDATE bookings SET status = ?, bed_id = ?, active_booking_bed_id = ?, monthly_rent = ? WHERE id = ?',
      [nextStatus, newBed.id, newBed.id, nextRent, id],
      conn
    );
    await recordBookingHistory(
      conn,
      id,
      b.status,
      nextStatus,
      `Assigned bed ${newBed.bed_label} (was ${oldLabel})${remarks && remarks.trim() ? ` — ${remarks}` : ''}`,
      actorName
    );

    return getBooking(id, conn);
  });
}

export async function previewCancel(
  id: number,
  mode: BookingCancelRefundMode,
  partialRefundAmount?: number | null,
  conn?: DbClient
): Promise<CancelPreviewDto> {
  const b = await queryOne<{ id: number; booking_number: string }>(
    'SELECT id, booking_number FROM bookings WHERE id = ?',
    [id],
    conn
  );
  if (!b) throw ApiError.notFound('Booking not found');

  const held = await computeTokenHeld(Number(b.id), conn);
  let refund = 0;
  let forfeit = 0;

  if (mode === BookingCancelRefundMode.FULL) {
    refund = held;
  } else if (mode === BookingCancelRefundMode.FORFEIT) {
    forfeit = held;
  } else {
    refund = scaleMoney(partialRefundAmount);
    if (refund < 0 || refund > held) {
      throw ApiError.badRequest(`Partial refund must be between ₹0.00 and ₹${formatMoney(held)}`);
    }
    forfeit = scaleMoney(subMoney(held, refund));
  }

  return {
    bookingId: Number(b.id),
    bookingNumber: b.booking_number,
    tokenHeld: held,
    refundAmount: refund,
    forfeitAmount: forfeit,
    refundMode: mode,
  };
}

export async function cancelBooking(
  id: number,
  actorName: string,
  cmd: CancelBookingCmd
): Promise<BookingDto> {
  if (!cmd.reason || !cmd.reason.trim()) {
    throw ApiError.badRequest('Cancellation reason is mandatory.');
  }

  return withTransaction(async (conn) => {
    const b = await queryOne<{
      id: number;
      resident_id: number;
      bed_id: number | null;
      status: BookingStatus;
    }>('SELECT id, resident_id, bed_id, status FROM bookings WHERE id = ?', [id], conn);
    if (!b) throw ApiError.notFound('Booking not found');
    if (b.status === BookingStatus.MOVED_IN || b.status === BookingStatus.CANCELLED) {
      throw ApiError.badRequest(`Booking cannot be cancelled in status ${b.status}`);
    }

    const calc = await previewCancel(id, cmd.refundMode, cmd.partialRefundAmount, conn);
    const today = todayDate();

    if (calc.refundAmount > 0) {
      await execute(
        `INSERT INTO token_transactions (booking_id, resident_id, transaction_type, amount, transaction_date, payment_method, reference_number, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          b.resident_id,
          TokenTransactionType.REFUND,
          calc.refundAmount,
          today,
          cmd.refundMethod ?? PaymentMethod.UPI,
          cmd.referenceNumber ?? null,
          `Cancellation refund (${cmd.refundMode}): ${cmd.reason.trim()}`,
        ],
        conn
      );
    }

    if (calc.forfeitAmount > 0) {
      await execute(
        `INSERT INTO token_transactions (booking_id, resident_id, transaction_type, amount, transaction_date, reason)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          id,
          b.resident_id,
          TokenTransactionType.FORFEIT,
          calc.forfeitAmount,
          today,
          `Cancellation forfeit (${cmd.refundMode}): ${cmd.reason.trim()}`,
        ],
        conn
      );
    }

    if (ACTIVE_HOLD_STATUSES.includes(b.status)) {
      await releaseReservedBedIfNeeded(conn, b.bed_id);
    }

    await execute(
      'UPDATE bookings SET status = ?, active_booking_bed_id = NULL WHERE id = ?',
      [BookingStatus.CANCELLED, id],
      conn
    );
    await recordBookingHistory(
      conn,
      id,
      b.status,
      BookingStatus.CANCELLED,
      `${cmd.reason.trim()} [${cmd.refundMode}]`,
      actorName
    );

    return getBooking(id, conn);
  });
}

export async function markNoShow(
  id: number,
  actorName: string,
  reason?: string | null
): Promise<BookingDto> {
  return withTransaction(async (conn) => {
    const b = await queryOne<{ id: number; bed_id: number | null; status: BookingStatus }>(
      'SELECT id, bed_id, status FROM bookings WHERE id = ?',
      [id],
      conn
    );
    if (!b) throw ApiError.notFound('Booking not found');
    if (!ACTIVE_HOLD_STATUSES.includes(b.status)) {
      throw ApiError.badRequest('Only BOOKED or CONFIRMED bookings can be marked No-Show.');
    }

    await releaseReservedBedIfNeeded(conn, b.bed_id);

    await execute(
      'UPDATE bookings SET status = ?, active_booking_bed_id = NULL WHERE id = ?',
      [BookingStatus.NO_SHOW, id],
      conn
    );
    await recordBookingHistory(
      conn,
      id,
      b.status,
      BookingStatus.NO_SHOW,
      reason && reason.trim() ? reason : 'Marked No-Show',
      actorName
    );

    return getBooking(id, conn);
  });
}

export async function runHoldExpiryAndOverdueCheck(asOfDate = todayDate()) {
  return withTransaction(async (conn) => {
    const expiredHolds = await query<{ id: number; bed_id: number | null }>(
      'SELECT id, bed_id FROM bookings WHERE status = ? AND hold_until_date IS NOT NULL AND hold_until_date < ?',
      [BookingStatus.BOOKED, asOfDate],
      conn
    );

    for (const b of expiredHolds) {
      await releaseReservedBedIfNeeded(conn, b.bed_id);
      await execute(
        'UPDATE bookings SET status = ?, active_booking_bed_id = NULL WHERE id = ?',
        [BookingStatus.EXPIRED, b.id],
        conn
      );
      await recordBookingHistory(
        conn,
        b.id,
        BookingStatus.BOOKED,
        BookingStatus.EXPIRED,
        'Hold expired automatically (no auto-forfeit applied)',
        'SYSTEM_SCHEDULER'
      );
    }

    const overdue = await query<{ id: number }>(
      `SELECT id FROM bookings
       WHERE status IN (?, ?) AND expected_move_in_date IS NOT NULL AND expected_move_in_date < ? AND overdue_arrival = FALSE`,
      [BookingStatus.BOOKED, BookingStatus.CONFIRMED, asOfDate],
      conn
    );
    for (const b of overdue) {
      await execute('UPDATE bookings SET overdue_arrival = TRUE WHERE id = ?', [b.id], conn);
    }

    return {
      expiredCount: expiredHolds.length,
      overdueFlaggedCount: overdue.length,
    };
  });
}
