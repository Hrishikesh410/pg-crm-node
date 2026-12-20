import type { Request, Response } from 'express';
import { z } from 'zod';
import { PAYMENT_METHOD_VALUES, type PaymentMethod } from '../models/enums.js';
import * as paymentService from '../services/paymentService.js';
import {
  optionalDateStr,
  parseOptionalInt,
  parseRequiredInt,
  positiveMoney,
  validateBody,
} from '../utils/validate.js';

const paymentSchema = z.object({
  residentId: z.coerce.number().int(),
  paymentDate: optionalDateStr,
  amount: positiveMoney,
  paymentMethod: z.enum(PAYMENT_METHOD_VALUES as [PaymentMethod, ...PaymentMethod[]]),
  referenceNumber: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  idempotencyKey: z.string().nullable().optional(),
  allocations: z
    .array(
      z.object({
        invoiceId: z.coerce.number().int(),
        amount: positiveMoney,
      })
    )
    .min(1, 'At least one invoice allocation is required'),
});

const reverseSchema = z.object({
  reason: z.string().trim().min(1, 'A mandatory reason is required to reverse a payment.'),
});

export async function list(req: Request, res: Response) {
  const residentId = parseOptionalInt(req.query.residentId);
  res.json(await paymentService.listPayments(residentId));
}

export async function record(req: Request, res: Response) {
  const body = validateBody(paymentSchema, req.body);
  res.json(await paymentService.recordPayment(body));
}

export async function reverse(req: Request, res: Response) {
  const id = parseRequiredInt(req.params.id);
  const body = validateBody(reverseSchema, req.body);
  res.json(await paymentService.reversePayment(id, body.reason));
}
