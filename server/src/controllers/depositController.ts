import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  DEPOSIT_TX_TYPE_VALUES,
  PAYMENT_METHOD_VALUES,
  type DepositTransactionType,
  type PaymentMethod,
} from '../models/enums.js';
import * as depositService from '../services/depositService.js';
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
  const propertyId = parseOptionalInt(req.query.propertyId);
  res.json(await depositService.listDepositSummaries(propertyId));
}

export async function transactions(req: Request, res: Response) {
  const stayId = parseOptionalInt(req.query.stayId);
  res.json(await depositService.listTransactions(stayId));
}

export async function record(req: Request, res: Response) {
  const body = validateBody(depositTxSchema, req.body);
  res.json(await depositService.recordTransaction(body));
}
