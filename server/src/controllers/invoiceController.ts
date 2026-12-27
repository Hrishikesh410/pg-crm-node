import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  INVOICE_STATUS_VALUES,
  LINE_ITEM_TYPE_VALUES,
  type LineItemType,
} from '../models/enums.js';
import { getTenantId } from '../middleware/security.js';
import * as invoiceService from '../services/invoiceService.js';
import { ApiError } from '../utils/apiError.js';
import {
  assertInvoiceOwnedByTenant,
  assertPropertyOwnedByTenant,
  assertResidentOwnedByTenant,
} from '../utils/tenantGuard.js';
import {
  parseOptionalEnum,
  parseOptionalInt,
  parseOptionalString,
  parseRequiredInt,
  positiveMoney,
  validateBody,
} from '../utils/validate.js';

const generateSchema = z.object({
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/, 'billingMonth must be YYYY-MM'),
  propertyId: z.coerce.number().int().nullable().optional(),
  draft: z.boolean().optional().default(false),
});

const chargeSchema = z.object({
  itemType: z.enum(LINE_ITEM_TYPE_VALUES as [LineItemType, ...LineItemType[]]),
  description: z.string().trim().min(1, 'Description is required'),
  amount: positiveMoney,
});

const voidSchema = z.object({
  reason: z.string().trim().min(1, 'Void reason is mandatory.'),
});

export async function list(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const propertyId = parseOptionalInt(req.query.propertyId);
  const residentId = parseOptionalInt(req.query.residentId);
  if (propertyId !== null) await assertPropertyOwnedByTenant(tenantId, propertyId);
  if (residentId !== null) await assertResidentOwnedByTenant(tenantId, residentId);
  const month = parseOptionalString(req.query.month);
  const status = parseOptionalEnum(req.query.status, INVOICE_STATUS_VALUES);
  res.json(await invoiceService.listInvoices(tenantId, propertyId, residentId, month, status));
}

export async function preview(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const billingMonth = typeof req.query.billingMonth === 'string' ? req.query.billingMonth : '';
  if (!/^\d{4}-\d{2}$/.test(billingMonth)) {
    throw ApiError.badRequest('billingMonth query parameter (YYYY-MM) is required.');
  }
  const propertyId = parseOptionalInt(req.query.propertyId);
  if (propertyId !== null) await assertPropertyOwnedByTenant(tenantId, propertyId);
  res.json(await invoiceService.previewMonthlyInvoices(tenantId, billingMonth, propertyId));
}

export async function generate(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const body = validateBody(generateSchema, req.body);
  if (body.propertyId !== null && body.propertyId !== undefined) {
    await assertPropertyOwnedByTenant(tenantId, body.propertyId);
  }
  res.json(
    await invoiceService.generateMonthlyInvoices(
      tenantId,
      body.billingMonth,
      body.propertyId ?? null,
      body.draft
    )
  );
}

export async function addCharge(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertInvoiceOwnedByTenant(tenantId, id);
  const body = validateBody(chargeSchema, req.body);
  res.json(await invoiceService.addCharge(id, body.itemType, body.description, body.amount));
}

export async function issue(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertInvoiceOwnedByTenant(tenantId, id);
  res.json(await invoiceService.issueDraftInvoice(id));
}

export async function voidInvoice(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertInvoiceOwnedByTenant(tenantId, id);
  const body = validateBody(voidSchema, req.body);
  res.json(await invoiceService.voidInvoice(id, body.reason));
}
