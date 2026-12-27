import type { Request, Response } from 'express';
import { z } from 'zod';
import { PAYMENT_METHOD_VALUES, type PaymentMethod } from '../models/enums.js';
import { getTenantId } from '../middleware/security.js';
import * as paymentService from '../services/paymentService.js';
import {
  assertInvoiceOwnedByTenant,
  assertPaymentOwnedByTenant,
  assertResidentOwnedByTenant,
} from '../utils/tenantGuard.js';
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
  const tenantId = getTenantId(req);
  const residentId = parseOptionalInt(req.query.residentId);
  if (residentId !== null) {
    await assertResidentOwnedByTenant(tenantId, residentId);
  }
  res.json(await paymentService.listPayments(tenantId, residentId));
}

export async function record(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const body = validateBody(paymentSchema, req.body);
  await assertResidentOwnedByTenant(tenantId, body.residentId);
  for (const alloc of body.allocations) {
    await assertInvoiceOwnedByTenant(tenantId, alloc.invoiceId);
  }
  res.json(await paymentService.recordPayment(tenantId, body));
}

export async function reverse(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertPaymentOwnedByTenant(tenantId, id);
  const body = validateBody(reverseSchema, req.body);
  res.json(await paymentService.reversePayment(id, body.reason));
}
