import type { Request, Response } from 'express';
import { z } from 'zod';
import { getOwner } from '../middleware/security.js';
import * as documentService from '../services/documentService.js';
import * as simpleOpsService from '../services/simpleOpsService.js';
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
  const owner = getOwner(req);
  res.json(await simpleOpsService.getHomeSummary(owner.id));
}

export async function unpaid(req: Request, res: Response) {
  const bucket =
    typeof req.query.bucket === 'string' && req.query.bucket ? req.query.bucket : 'ALL';
  res.json(await simpleOpsService.getUnpaidList(bucket));
}

export async function emptyBeds(_req: Request, res: Response) {
  res.json(await simpleOpsService.getEmptyBeds());
}

export async function leavingSoon(_req: Request, res: Response) {
  res.json(await simpleOpsService.getLeavingSoon());
}

export async function search(req: Request, res: Response) {
  const owner = getOwner(req);
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  res.json(await simpleOpsService.search(owner.id, q));
}

export async function changeRoom(req: Request, res: Response) {
  const body = validateBody(changeRoomSchema, req.body);
  res.json(await simpleOpsService.changeRoom(body));
}

export async function listDocuments(req: Request, res: Response) {
  const residentId = parseRequiredInt(req.params.residentId, 'residentId');
  res.json(await documentService.listDocuments(residentId));
}

export async function uploadDocument(req: Request, res: Response) {
  const residentId = parseRequiredInt(req.params.residentId, 'residentId');
  const docType = typeof req.body?.docType === 'string' ? req.body.docType : '';
  res.json(await documentService.uploadDocument(residentId, docType, req.file));
}

export async function downloadDocument(req: Request, res: Response) {
  const docId = parseRequiredInt(req.params.docId, 'docId');
  const file = await documentService.loadDocumentFile(docId);
  res.setHeader('Content-Disposition', `inline; filename="${file.fileName}"`);
  res.setHeader('Content-Type', file.contentType);
  res.send(file.bytes);
}
