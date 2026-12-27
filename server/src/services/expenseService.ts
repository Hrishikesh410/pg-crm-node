import { execute, query, queryOne } from '../db/pool.js';
import { EXPENSE_CATEGORY_VALUES, ExpenseCategory, PaymentMethod } from '../models/enums.js';
import { ApiError } from '../utils/apiError.js';
import { normalizeDateValue, todayDate, yearMonthEnd, yearMonthStart } from '../utils/date.js';
import { addMoney, scaleMoney } from '../utils/money.js';

export interface CreateExpenseCmd {
  propertyId: number;
  category: ExpenseCategory;
  description: string;
  amount: number;
  expenseDate?: string | null;
  paymentMethod: PaymentMethod;
  notes?: string | null;
}

export interface ExpenseDto {
  id: number;
  propertyId: number;
  propertyName: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  expenseDate: string;
  paymentMethod: PaymentMethod;
  notes: string | null;
  adjustment: boolean;
  adjustedExpenseId: number | null;
  adjustmentReason: string | null;
}

interface ExpenseDetailRow {
  id: number;
  property_id: number;
  property_name: string;
  category: ExpenseCategory;
  description: string;
  amount: string | number;
  expense_date: string;
  payment_method: PaymentMethod;
  notes: string | null;
  is_adjustment: number | boolean;
  adjusted_expense_id: number | null;
  adjustment_reason: string | null;
}

const EXPENSE_DETAIL_SELECT = `
  SELECT e.*, p.name AS property_name
  FROM expenses e
  JOIN properties p ON e.property_id = p.id
`;

function toExpenseDto(e: ExpenseDetailRow): ExpenseDto {
  return {
    id: Number(e.id),
    propertyId: Number(e.property_id),
    propertyName: e.property_name,
    category: e.category,
    description: e.description,
    amount: scaleMoney(e.amount),
    expenseDate: normalizeDateValue(e.expense_date)!,
    paymentMethod: e.payment_method,
    notes: e.notes ?? null,
    adjustment: Boolean(e.is_adjustment),
    adjustedExpenseId: e.adjusted_expense_id !== null ? Number(e.adjusted_expense_id) : null,
    adjustmentReason: e.adjustment_reason ?? null,
  };
}

export async function listExpensesWithSummary(
  tenantId: number,
  propertyId: number | null,
  category: ExpenseCategory | null,
  month: string | null
) {
  let fromDate: string | null = null;
  let toDate: string | null = null;
  if (month && month.trim()) {
    fromDate = yearMonthStart(month.trim());
    toDate = yearMonthEnd(month.trim());
  }

  const rows = await query<ExpenseDetailRow>(
    `${EXPENSE_DETAIL_SELECT}
     WHERE p.owner_id = ?
       AND (? IS NULL OR p.id = ?)
       AND (? IS NULL OR e.category = ?)
       AND (? IS NULL OR e.expense_date >= ?)
       AND (? IS NULL OR e.expense_date <= ?)
     ORDER BY e.expense_date DESC, e.id DESC`,
    [tenantId, propertyId, propertyId, category, category, fromDate, fromDate, toDate, toDate]
  );

  let total = 0;
  const byCategory: Record<string, number> = {};
  for (const c of EXPENSE_CATEGORY_VALUES) {
    byCategory[c] = 0;
  }
  for (const e of rows) {
    total = addMoney(total, e.amount);
    byCategory[e.category] = addMoney(byCategory[e.category] ?? 0, e.amount);
  }

  return {
    expenses: rows.map(toExpenseDto),
    totalAmount: scaleMoney(total),
    categorySummary: byCategory,
  };
}

export async function createExpense(cmd: CreateExpenseCmd): Promise<ExpenseDto> {
  const prop = await queryOne('SELECT id FROM properties WHERE id = ?', [cmd.propertyId]);
  if (!prop) throw ApiError.notFound('Property not found');

  const amt = scaleMoney(cmd.amount);
  if (amt <= 0) throw ApiError.badRequest('Expense amount must be positive.');

  const res = await execute(
    `INSERT INTO expenses (property_id, category, description, amount, expense_date, payment_method, notes, is_adjustment)
     VALUES (?, ?, ?, ?, ?, ?, ?, FALSE)`,
    [
      cmd.propertyId,
      cmd.category,
      cmd.description.trim(),
      amt,
      cmd.expenseDate || todayDate(),
      cmd.paymentMethod,
      cmd.notes ?? null,
    ]
  );
  const row = await queryOne<ExpenseDetailRow>(`${EXPENSE_DETAIL_SELECT} WHERE e.id = ?`, [res.insertId]);
  return toExpenseDto(row!);
}

export async function createAdjustment(
  expenseId: number,
  adjustmentAmount: number,
  reason: string
): Promise<ExpenseDto> {
  if (!reason || !reason.trim()) {
    throw ApiError.badRequest('Adjustment reason is mandatory.');
  }
  const original = await queryOne<ExpenseDetailRow>(`${EXPENSE_DETAIL_SELECT} WHERE e.id = ?`, [expenseId]);
  if (!original) throw ApiError.notFound('Expense not found');

  const res = await execute(
    `INSERT INTO expenses (property_id, category, description, amount, expense_date, payment_method, is_adjustment, adjusted_expense_id, adjustment_reason)
     VALUES (?, ?, ?, ?, ?, ?, TRUE, ?, ?)`,
    [
      original.property_id,
      original.category,
      `Adjustment for: ${original.description}`,
      scaleMoney(adjustmentAmount),
      todayDate(),
      original.payment_method,
      original.id,
      reason.trim(),
    ]
  );
  const row = await queryOne<ExpenseDetailRow>(`${EXPENSE_DETAIL_SELECT} WHERE e.id = ?`, [res.insertId]);
  return toExpenseDto(row!);
}
