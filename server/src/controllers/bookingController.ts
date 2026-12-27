import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  BOOKING_CANCEL_REFUND_MODE_VALUES,
  BOOKING_STATUS_VALUES,
  PAYMENT_METHOD_VALUES,
  type BookingCancelRefundMode,
  type PaymentMethod,
} from '../models/enums.js';
import { getOwner, getTenantId } from '../middleware/security.js';
import * as bookingService from '../services/bookingService.js';
import { ApiError } from '../utils/apiError.js';
import {
  assertBedOwnedByTenant,
  assertBookingOwnedByTenant,
  assertPropertyOwnedByTenant,
  assertResidentOwnedByTenant,
} from '../utils/tenantGuard.js';
import {
  nonNegativeMoney,
  optionalDateStr,
  parseOptionalEnum,
  parseOptionalInt,
  parseOptionalString,
  parseRequiredInt,
  positiveMoney,
  requiredDateStr,
  validateBody,
} from '../utils/validate.js';

const baseBookingFields = {
  fullName: z.string().nullable().optional(),
  mobile: z.string().nullable().optional(),
  bedId: z.coerce.number().int().nullable().optional(),
  expectedMoveInDate: optionalDateStr,
  holdUntilDate: optionalDateStr,
  monthlyRent: positiveMoney.nullable().optional(),
  expectedDeposit: nonNegativeMoney.nullable().optional(),
  source: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
};

const createBookingSchema = z.object({
  residentId: z.coerce.number().int().nullable().optional(),
  ...baseBookingFields,
  tokenAmount: nonNegativeMoney.nullable().optional(),
  tokenMethod: z.enum(PAYMENT_METHOD_VALUES as [PaymentMethod, ...PaymentMethod[]]).nullable().optional(),
  tokenReference: z.string().nullable().optional(),
  enquiryOnly: z.boolean().optional().default(false),
});

const updateBookingSchema = z.object(baseBookingFields);

const remarksSchema = z.object({
  remarks: z.string().nullable().optional(),
});

const rescheduleSchema = z.object({
  expectedMoveInDate: requiredDateStr,
  holdUntilDate: optionalDateStr,
  remarks: z.string().nullable().optional(),
});

const extendHoldSchema = z.object({
  holdUntilDate: requiredDateStr,
  remarks: z.string().nullable().optional(),
});

const changeBedSchema = z.object({
  newBedId: z.coerce.number().int(),
  remarks: z.string().nullable().optional(),
});

const cancelSchema = z.object({
  refundMode: z.enum(BOOKING_CANCEL_REFUND_MODE_VALUES as [BookingCancelRefundMode, ...BookingCancelRefundMode[]]),
  partialRefundAmount: nonNegativeMoney.nullable().optional(),
  refundMethod: z.enum(PAYMENT_METHOD_VALUES as [PaymentMethod, ...PaymentMethod[]]).nullable().optional(),
  referenceNumber: z.string().nullable().optional(),
  reason: z.string().trim().min(1, 'Cancellation reason is mandatory.'),
});

export async function list(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const propertyId = parseOptionalInt(req.query.propertyId);
  if (propertyId !== null) await assertPropertyOwnedByTenant(tenantId, propertyId);
  const status = parseOptionalEnum(req.query.status, BOOKING_STATUS_VALUES);
  const q = parseOptionalString(req.query.q);
  res.json(await bookingService.listBookings(tenantId, propertyId, status, q));
}

export async function runExpiryCheck(_req: Request, res: Response) {
  res.json(await bookingService.runHoldExpiryAndOverdueCheck());
}

export async function getById(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertBookingOwnedByTenant(tenantId, id);
  res.json(await bookingService.getBooking(id));
}

export async function create(req: Request, res: Response) {
  const owner = getOwner(req);
  const tenantId = getTenantId(req);
  const body = validateBody(createBookingSchema, req.body);
  if (body.residentId !== null && body.residentId !== undefined) {
    await assertResidentOwnedByTenant(tenantId, body.residentId);
  }
  if (body.bedId !== null && body.bedId !== undefined) {
    await assertBedOwnedByTenant(tenantId, body.bedId);
  }
  res.json(await bookingService.createBooking(tenantId, owner.name, body));
}

export async function update(req: Request, res: Response) {
  const owner = getOwner(req);
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertBookingOwnedByTenant(tenantId, id);
  const body = validateBody(updateBookingSchema, req.body);
  if (body.bedId !== null && body.bedId !== undefined) {
    await assertBedOwnedByTenant(tenantId, body.bedId);
  }
  res.json(await bookingService.updateBooking(id, owner.name, body));
}

export async function confirm(req: Request, res: Response) {
  const owner = getOwner(req);
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertBookingOwnedByTenant(tenantId, id);
  const body = req.body ? validateBody(remarksSchema, req.body) : {};
  res.json(await bookingService.confirmBooking(id, owner.name, body.remarks));
}

export async function reschedule(req: Request, res: Response) {
  const owner = getOwner(req);
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertBookingOwnedByTenant(tenantId, id);
  const body = validateBody(rescheduleSchema, req.body);
  res.json(
    await bookingService.rescheduleBooking(
      id,
      owner.name,
      body.expectedMoveInDate,
      body.holdUntilDate,
      body.remarks
    )
  );
}

export async function extendHold(req: Request, res: Response) {
  const owner = getOwner(req);
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertBookingOwnedByTenant(tenantId, id);
  const body = validateBody(extendHoldSchema, req.body);
  res.json(await bookingService.extendHold(id, owner.name, body.holdUntilDate, body.remarks));
}

export async function changeBed(req: Request, res: Response) {
  const owner = getOwner(req);
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertBookingOwnedByTenant(tenantId, id);
  const body = validateBody(changeBedSchema, req.body);
  await assertBedOwnedByTenant(tenantId, body.newBedId);
  res.json(await bookingService.changeBed(id, owner.name, body.newBedId, body.remarks));
}

export async function previewCancel(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertBookingOwnedByTenant(tenantId, id);
  const mode = req.query.refundMode as BookingCancelRefundMode | undefined;
  if (!mode || !BOOKING_CANCEL_REFUND_MODE_VALUES.includes(mode)) {
    throw ApiError.badRequest('Valid refundMode is required (FULL, PARTIAL, FORFEIT).');
  }
  const partial =
    req.query.partialRefundAmount !== undefined && req.query.partialRefundAmount !== ''
      ? Number(req.query.partialRefundAmount)
      : null;
  res.json(await bookingService.previewCancel(id, mode, partial));
}

export async function cancel(req: Request, res: Response) {
  const owner = getOwner(req);
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertBookingOwnedByTenant(tenantId, id);
  const body = validateBody(cancelSchema, req.body);
  res.json(await bookingService.cancelBooking(id, owner.name, body));
}

export async function noShow(req: Request, res: Response) {
  const owner = getOwner(req);
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertBookingOwnedByTenant(tenantId, id);
  const body = req.body ? validateBody(remarksSchema, req.body) : {};
  res.json(await bookingService.markNoShow(id, owner.name, body.remarks));
}
