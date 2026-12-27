import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  EXPENSE_CATEGORY_VALUES,
  PAYMENT_METHOD_VALUES,
  type ExpenseCategory,
  type PaymentMethod,
} from '../models/enums.js';
import { getTenantId } from '../middleware/security.js';
import * as expenseService from '../services/expenseService.js';
import {
  assertExpenseOwnedByTenant,
  assertPropertyOwnedByTenant,
} from '../utils/tenantGuard.js';
import {
  optionalDateStr,
  parseOptionalEnum,
  parseOptionalInt,
  parseOptionalString,
  parseRequiredInt,
  positiveMoney,
  validateBody,
} from '../utils/validate.js';

const expenseSchema = z.object({
  propertyId: z.coerce.number().int(),
  category: z.enum(EXPENSE_CATEGORY_VALUES as [ExpenseCategory, ...ExpenseCategory[]]),
  description: z.string().trim().min(1, 'Description is required'),
  amount: positiveMoney,
  expenseDate: optionalDateStr,
  paymentMethod: z.enum(PAYMENT_METHOD_VALUES as [PaymentMethod, ...PaymentMethod[]]),
  notes: z.string().nullable().optional(),
});

const adjustSchema = z.object({
  adjustmentAmount: z.coerce.number().refine((v) => Number.isFinite(v), 'Invalid amount'),
  reason: z.string().trim().min(1, 'Adjustment reason is mandatory.'),
});

export async function list(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const propertyId = parseOptionalInt(req.query.propertyId);
  if (propertyId !== null) await assertPropertyOwnedByTenant(tenantId, propertyId);
  const category = parseOptionalEnum(req.query.category, EXPENSE_CATEGORY_VALUES);
  const month = parseOptionalString(req.query.month);
  res.json(await expenseService.listExpensesWithSummary(tenantId, propertyId, category, month));
}

export async function create(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const body = validateBody(expenseSchema, req.body);
  await assertPropertyOwnedByTenant(tenantId, body.propertyId);
  res.json(await expenseService.createExpense(body));
}

export async function adjust(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertExpenseOwnedByTenant(tenantId, id);
  const body = validateBody(adjustSchema, req.body);
  res.json(await expenseService.createAdjustment(id, body.adjustmentAmount, body.reason));
}
