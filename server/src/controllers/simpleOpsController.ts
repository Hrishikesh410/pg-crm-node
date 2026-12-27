import type { Request, Response } from 'express';
import { z } from 'zod';
import { getTenantId } from '../middleware/security.js';
import * as documentService from '../services/documentService.js';
import * as simpleOpsService from '../services/simpleOpsService.js';
import { sanitizeContentDispositionFileName } from '../services/storageService.js';
import { assertBedOwnedByTenant, assertStayOwnedByTenant } from '../utils/tenantGuard.js';
import {
  parseRequiredInt,
  positiveMoney,
  requiredDateStr,
  validateBody,
} from '../utils/validate.js';

const changeRoomSchema = z.object({
  stayId: z.coerce.number().int(),
  newBedId: z.coerce.number().int(),
  changeDate: requiredDateStr,
  newMonthlyRent: positiveMoney.nullable().optional(),
  notes: z.string().nullable().optional(),
});

export async function homeSummary(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  res.json(await simpleOpsService.getHomeSummary(tenantId));
}

export async function unpaid(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const bucket =
    typeof req.query.bucket === 'string' && req.query.bucket ? req.query.bucket : 'ALL';
  res.json(await simpleOpsService.getUnpaidList(tenantId, bucket));
}

export async function emptyBeds(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  res.json(await simpleOpsService.getEmptyBeds(tenantId));
}

export async function leavingSoon(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  res.json(await simpleOpsService.getLeavingSoon(tenantId));
}

export async function search(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  res.json(await simpleOpsService.search(tenantId, q));
}

export async function changeRoom(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const body = validateBody(changeRoomSchema, req.body);
  await assertStayOwnedByTenant(tenantId, body.stayId);
  await assertBedOwnedByTenant(tenantId, body.newBedId);
  res.json(await simpleOpsService.changeRoom(body));
}

export async function listDocuments(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const residentId = parseRequiredInt(req.params.residentId, 'residentId');
  res.json(await documentService.listDocuments(tenantId, residentId));
}

export async function uploadDocument(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const residentId = parseRequiredInt(req.params.residentId, 'residentId');
  const docType = typeof req.body?.docType === 'string' ? req.body.docType : '';
  res.json(await documentService.uploadDocument(tenantId, residentId, docType, req.file));
}

export async function downloadDocument(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const docId = parseRequiredInt(req.params.docId, 'docId');
  const file = await documentService.loadDocumentFile(tenantId, docId);
  const safeName = sanitizeContentDispositionFileName(file.fileName);
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('Content-Type', file.contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(file.bytes);
}
