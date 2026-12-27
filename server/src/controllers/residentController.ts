import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  DOC_VERIFICATION_STATUS_VALUES,
  RESIDENT_STATUS_VALUES,
  type DocumentVerificationStatus,
  type ResidentStatus,
} from '../models/enums.js';
import { getTenantId } from '../middleware/security.js';
import * as residentService from '../services/residentService.js';
import { assertResidentOwnedByTenant } from '../utils/tenantGuard.js';
import {
  optionalDateStr,
  parseOptionalBool,
  parseOptionalEnum,
  parseOptionalString,
  parseRequiredInt,
  validateBody,
} from '../utils/validate.js';

const residentSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required'),
  mobile: z.string().trim().min(1, 'Mobile is required'),
  email: z.string().nullable().optional(),
  gender: z.string().nullable().optional(),
  dateOfBirth: optionalDateStr,
  permanentAddress: z.string().nullable().optional(),
  currentAddress: z.string().nullable().optional(),
  emergencyContactName: z.string().nullable().optional(),
  emergencyContactPhone: z.string().nullable().optional(),
  emergencyContactRelation: z.string().nullable().optional(),
  idDocumentType: z.string().nullable().optional(),
  idDocumentNumber: z.string().nullable().optional(),
  documentVerificationStatus: z
    .enum(DOC_VERIFICATION_STATUS_VALUES as [DocumentVerificationStatus, ...DocumentVerificationStatus[]])
    .nullable()
    .optional(),
  status: z
    .enum(RESIDENT_STATUS_VALUES as [ResidentStatus, ...ResidentStatus[]])
    .nullable()
    .optional(),
  notes: z.string().nullable().optional(),
});

export async function list(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const q = parseOptionalString(req.query.q);
  const status = parseOptionalEnum(req.query.status, RESIDENT_STATUS_VALUES);
  const kycPending = parseOptionalBool(req.query.kycPending);
  res.json(await residentService.listResidents(tenantId, q, status, kycPending));
}

export async function profile(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertResidentOwnedByTenant(tenantId, id);
  res.json(await residentService.getResidentProfile(id));
}

export async function create(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const body = validateBody(residentSchema, req.body);
  res.json(await residentService.createResident(tenantId, body));
}

export async function update(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertResidentOwnedByTenant(tenantId, id);
  const body = validateBody(residentSchema, req.body);
  res.json(await residentService.updateResident(id, body));
}
