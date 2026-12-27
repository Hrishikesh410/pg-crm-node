import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  DEPOSIT_TX_TYPE_VALUES,
  PAYMENT_METHOD_VALUES,
  type DepositTransactionType,
  type PaymentMethod,
} from '../models/enums.js';
import { getTenantId } from '../middleware/security.js';
import * as depositService from '../services/depositService.js';
import {
  assertPropertyOwnedByTenant,
  assertStayOwnedByTenant,
} from '../utils/tenantGuard.js';
import {
  optionalDateStr,
  parseOptionalInt,
  positiveMoney,
  validateBody,
} from '../utils/validate.js';

const depositTxSchema = z.object({
  stayId: z.coerce.number().int(),
  transactionType: z.enum(DEPOSIT_TX_TYPE_VALUES as [DepositTransactionType, ...DepositTransactionType[]]),
  amount: positiveMoney,
  transactionDate: optionalDateStr,
  paymentMethod: z.enum(PAYMENT_METHOD_VALUES as [PaymentMethod, ...PaymentMethod[]]).nullable().optional(),
  referenceNumber: z.string().nullable().optional(),
  reason: z.string().nullable().optional(),
});

export async function summary(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const propertyId = parseOptionalInt(req.query.propertyId);
  if (propertyId !== null) await assertPropertyOwnedByTenant(tenantId, propertyId);
  res.json(await depositService.listDepositSummaries(tenantId, propertyId));
}

export async function transactions(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const stayId = parseOptionalInt(req.query.stayId);
  if (stayId !== null) await assertStayOwnedByTenant(tenantId, stayId);
  res.json(await depositService.listTransactions(tenantId, stayId));
}

export async function record(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const body = validateBody(depositTxSchema, req.body);
  await assertStayOwnedByTenant(tenantId, body.stayId);
  res.json(await depositService.recordTransaction(body));
}
