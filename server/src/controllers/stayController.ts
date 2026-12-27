import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  PAYMENT_METHOD_VALUES,
  STAY_STATUS_VALUES,
  type PaymentMethod,
} from '../models/enums.js';
import { getTenantId } from '../middleware/security.js';
import * as stayService from '../services/stayService.js';
import {
  assertBedOwnedByTenant,
  assertBookingOwnedByTenant,
  assertPropertyOwnedByTenant,
  assertResidentOwnedByTenant,
  assertStayOwnedByTenant,
} from '../utils/tenantGuard.js';
import {
  nonNegativeMoney,
  optionalDateStr,
  parseOptionalEnum,
  parseOptionalInt,
  parseRequiredInt,
  positiveMoney,
  requiredDateStr,
  validateBody,
} from '../utils/validate.js';

const moveInSchema = z.object({
  residentId: z.coerce.number().int(),
  bedId: z.coerce.number().int(),
  moveInDate: requiredDateStr,
  monthlyRent: positiveMoney,
  expectedDeposit: nonNegativeMoney,
  depositReceived: nonNegativeMoney.nullable().optional(),
  depositMethod: z.enum(PAYMENT_METHOD_VALUES as [PaymentMethod, ...PaymentMethod[]]).nullable().optional(),
  depositReference: z.string().nullable().optional(),
  bookingId: z.coerce.number().int().nullable().optional(),
});

const noticeSchema = z.object({
  expectedMoveOutDate: optionalDateStr,
});

const moveOutSchema = z.object({
  moveOutDate: requiredDateStr,
  checkoutReason: z.string().trim().min(1, 'Checkout reason is required'),
  depositDeduction: nonNegativeMoney.nullable().optional(),
  deductionReason: z.string().nullable().optional(),
  refundMethod: z.enum(PAYMENT_METHOD_VALUES as [PaymentMethod, ...PaymentMethod[]]).nullable().optional(),
  refundReference: z.string().nullable().optional(),
  settlementNotes: z.string().nullable().optional(),
});

export async function list(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const status = parseOptionalEnum(req.query.status, STAY_STATUS_VALUES);
  const propertyId = parseOptionalInt(req.query.propertyId);
  if (propertyId !== null) await assertPropertyOwnedByTenant(tenantId, propertyId);
  res.json(await stayService.listStays(tenantId, status, propertyId));
}

export async function moveIn(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const body = validateBody(moveInSchema, req.body);
  await assertResidentOwnedByTenant(tenantId, body.residentId);
  await assertBedOwnedByTenant(tenantId, body.bedId);
  if (body.bookingId !== null && body.bookingId !== undefined) {
    await assertBookingOwnedByTenant(tenantId, body.bookingId);
  }
  res.json(await stayService.moveIn(body));
}

export async function giveNotice(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const stayId = parseRequiredInt(req.params.stayId, 'stayId');
  await assertStayOwnedByTenant(tenantId, stayId);
  const body = validateBody(noticeSchema, req.body);
  res.json(await stayService.giveNotice(stayId, body.expectedMoveOutDate ?? null));
}

export async function previewMoveOut(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const stayId = parseRequiredInt(req.params.stayId, 'stayId');
  await assertStayOwnedByTenant(tenantId, stayId);
  res.json(await stayService.previewMoveOut(stayId));
}

export async function moveOut(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const stayId = parseRequiredInt(req.params.stayId, 'stayId');
  await assertStayOwnedByTenant(tenantId, stayId);
  const body = validateBody(moveOutSchema, req.body);
  res.json(await stayService.moveOut(stayId, body));
}
