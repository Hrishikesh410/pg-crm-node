import type { Request, Response } from 'express';
import { z } from 'zod';
import * as electricityService from '../services/electricityService.js';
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
  const propertyId = parseOptionalInt(req.query.propertyId);
  const month = typeof req.query.month === 'string' ? req.query.month : null;
  res.json(await electricityService.listBills(propertyId, month));
}

export async function create(req: Request, res: Response) {
  const body = validateBody(elecSchema, req.body);
  res.json(await electricityService.createAndSplitBill(body));
}
