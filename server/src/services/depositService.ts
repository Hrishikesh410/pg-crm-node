import { execute, query, queryOne } from '../db/pool.js';
import { DepositTransactionType, PaymentMethod, StayStatus } from '../models/enums.js';
import { ApiError } from '../utils/apiError.js';
import { normalizeDateValue, todayDate } from '../utils/date.js';
import { formatMoney, scaleMoney, subMoney } from '../utils/money.js';
import { computeDepositBalances } from './stayService.js';

export interface DepositSummaryDto {
  stayId: number;
  residentId: number;
  residentName: string;
  propertyName: string;
  bedLabel: string;
  stayStatus: StayStatus;
  expectedDeposit: number;
  receivedAmount: number;
  outstandingAmount: number;
  deductions: number;
  refunds: number;
  currentBalance: number;
}

export interface DepositTxCmd {
  stayId: number;
  transactionType: DepositTransactionType;
  amount: number;
  transactionDate?: string | null;
  paymentMethod?: PaymentMethod | null;
  referenceNumber?: string | null;
  reason?: string | null;
}

export async function listDepositSummaries(
  tenantId: number,
  propertyId: number | null
): Promise<DepositSummaryDto[]> {
  const stays = await query<{
    id: number;
    resident_id: number;
    resident_name: string;
    property_name: string;
    room_number: string;
    bed_label: string;
    status: StayStatus;
    expected_deposit: string | number;
  }>(
    `SELECT s.id, s.resident_id, r.full_name AS resident_name, p.name AS property_name,
            rm.room_number, b.bed_label, s.status, s.expected_deposit
     FROM stays s
     JOIN residents r ON s.resident_id = r.id
     JOIN beds b ON s.bed_id = b.id
     JOIN rooms rm ON b.room_id = rm.id
     JOIN floors fl ON rm.floor_id = fl.id
     JOIN properties p ON fl.property_id = p.id
     WHERE p.owner_id = ? AND (? IS NULL OR p.id = ?)
     ORDER BY s.move_in_date DESC`,
    [tenantId, propertyId, propertyId]
  );

  const result: DepositSummaryDto[] = [];
  for (const s of stays) {
    const bal = await computeDepositBalances(Number(s.id));
    const expected = scaleMoney(s.expected_deposit);
    let outstanding = subMoney(expected, bal.received);
    if (outstanding < 0) outstanding = 0;

    result.push({
      stayId: Number(s.id),
      residentId: Number(s.resident_id),
      residentName: s.resident_name,
      propertyName: s.property_name,
      bedLabel: `${s.room_number} / ${s.bed_label}`,
      stayStatus: s.status,
      expectedDeposit: expected,
      receivedAmount: bal.received,
      outstandingAmount: scaleMoney(outstanding),
      deductions: bal.deducted,
      refunds: bal.refunded,
      currentBalance: bal.currentBalance,
    });
  }
  return result;
}

interface DepositTxRow {
  id: number;
  stay_id: number;
  resident_id: number;
  resident_name: string;
  transaction_type: DepositTransactionType;
  amount: string | number;
  transaction_date: string;
  payment_method: string | null;
  reference_number: string | null;
  reason: string | null;
}

export async function listTransactions(tenantId: number, stayId: number | null) {
  const order = stayId !== null ? 'ASC' : 'DESC';
  const rows = await query<DepositTxRow>(
    `SELECT dt.*, r.full_name AS resident_name
     FROM deposit_transactions dt
     JOIN residents r ON dt.resident_id = r.id
     WHERE r.owner_id = ? AND (? IS NULL OR dt.stay_id = ?)
     ORDER BY dt.transaction_date ${order}, dt.id ${order}`,
    [tenantId, stayId, stayId]
  );

  return rows.map((tx) => ({
    id: Number(tx.id),
    stayId: Number(tx.stay_id),
    residentId: Number(tx.resident_id),
    residentName: tx.resident_name,
    transactionType: tx.transaction_type,
    amount: scaleMoney(tx.amount),
    transactionDate: normalizeDateValue(tx.transaction_date),
    paymentMethod: tx.payment_method ?? null,
    referenceNumber: tx.reference_number ?? null,
    reason: tx.reason ?? null,
  }));
}

export async function recordTransaction(cmd: DepositTxCmd) {
  const stay = await queryOne<{ id: number; resident_id: number }>(
    'SELECT id, resident_id FROM stays WHERE id = ?',
    [cmd.stayId]
  );
  if (!stay) throw ApiError.notFound('Stay not found');

  const amt = scaleMoney(cmd.amount);
  if (amt <= 0) throw ApiError.badRequest('Transaction amount must be positive.');

  const bal = await computeDepositBalances(Number(stay.id));
  if (
    (cmd.transactionType === DepositTransactionType.DEDUCTION ||
      cmd.transactionType === DepositTransactionType.REFUND) &&
    amt > bal.currentBalance
  ) {
    throw ApiError.badRequest(
      `Amount exceeds current held deposit balance (₹${formatMoney(bal.currentBalance)}).`
    );
  }

  const res = await execute(
    `INSERT INTO deposit_transactions (stay_id, resident_id, transaction_type, amount, transaction_date, payment_method, reference_number, reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      stay.id,
      stay.resident_id,
      cmd.transactionType,
      amt,
      cmd.transactionDate || todayDate(),
      cmd.paymentMethod ?? null,
      cmd.referenceNumber ?? null,
      cmd.reason ?? null,
    ]
  );

  return {
    id: res.insertId,
    stayId: Number(stay.id),
    transactionType: cmd.transactionType,
    amount: amt,
  };
}
