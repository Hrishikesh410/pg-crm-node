import type { Request, Response } from 'express';
import { z } from 'zod';
import { getTenantId } from '../middleware/security.js';
import * as electricityService from '../services/electricityService.js';
import {
  assertPropertyOwnedByTenant,
  assertRoomOwnedByTenant,
} from '../utils/tenantGuard.js';
import {
  nonNegativeMoney,
  parseOptionalInt,
  positiveMoney,
  validateBody,
} from '../utils/validate.js';

const elecSchema = z.object({
  roomId: z.coerce.number().int(),
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/, 'billingMonth must be YYYY-MM'),
  previousReading: nonNegativeMoney,
  currentReading: nonNegativeMoney,
  ratePerUnit: positiveMoney,
  addToInvoices: z.boolean().optional().default(false),
  notes: z.string().nullable().optional(),
});

export async function list(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const propertyId = parseOptionalInt(req.query.propertyId);
  if (propertyId !== null) await assertPropertyOwnedByTenant(tenantId, propertyId);
  const month = typeof req.query.month === 'string' ? req.query.month : null;
  res.json(await electricityService.listBills(tenantId, propertyId, month));
}

export async function create(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const body = validateBody(elecSchema, req.body);
  await assertRoomOwnedByTenant(tenantId, body.roomId);
  res.json(await electricityService.createAndSplitBill(body));
}
