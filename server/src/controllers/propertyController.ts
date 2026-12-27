import type { Request, Response } from 'express';
import { z } from 'zod';
import { BED_STATUS_VALUES, type BedStatus } from '../models/enums.js';
import { getTenantId } from '../middleware/security.js';
import * as propertyService from '../services/propertyService.js';
import {
  assertBedOwnedByTenant,
  assertFloorOwnedByTenant,
  assertPropertyOwnedByTenant,
  assertRoomOwnedByTenant,
} from '../utils/tenantGuard.js';
import {
  parseOptionalBool,
  parseOptionalInt,
  parseRequiredInt,
  positiveMoney,
  validateBody,
} from '../utils/validate.js';

const basePropertyFields = {
  name: z.string().trim().min(1, 'Name is required'),
  address: z.string().trim().min(1, 'Address is required'),
  city: z.string().trim().min(1, 'City is required'),
  state: z.string().trim().min(1, 'State is required'),
  pincode: z.string().nullable().optional(),
  propertyType: z.string().nullable().optional(),
  contactPhone: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
};

const propertySchema = z.object({
  ...basePropertyFields,
  archived: z.boolean().nullable().optional(),
});

const floorSchema = z.object({
  name: z.string().trim().min(1, 'Floor name is required'),
  floorNumber: z.coerce.number().int(),
});

const roomSchema = z.object({
  roomNumber: z.string().trim().min(1, 'Room number is required'),
  sharingCapacity: z.coerce.number().int().min(1),
  baseRent: positiveMoney,
  amenities: z.string().nullable().optional(),
  autoCreateBeds: z.boolean().nullable().optional(),
});

const updateRoomCapacitySchema = z.object({
  sharingCapacity: z.coerce.number().int().min(1).max(20),
  baseRent: positiveMoney.nullable().optional(),
  amenities: z.string().nullable().optional(),
});

const bulkRoomsSchema = z.object({
  prefix: z.string().nullable().optional(),
  startNumber: z.coerce.number().int(),
  count: z.coerce.number().int().min(1).max(50),
  sharingCapacity: z.coerce.number().int().min(1).max(20),
  baseRent: positiveMoney,
  amenities: z.string().nullable().optional(),
});

const duplicateFloorSchema = z.object({
  name: z.string().trim().min(1, 'Floor name is required'),
  floorNumber: z.coerce.number().int(),
});

const duplicateRoomSchema = z.object({
  roomNumber: z.string().trim().min(1, 'Room number is required'),
});

const csvImportSchema = z.object({
  csvContent: z.string().min(1, 'CSV content is required'),
});

const bedSchema = z.object({
  bedLabel: z.string().trim().min(1, 'Bed label is required'),
});

const bedStatusSchema = z.object({
  status: z.enum(BED_STATUS_VALUES as [BedStatus, ...BedStatus[]]).nullable().optional(),
  reason: z.string().nullable().optional(),
  archived: z.boolean().nullable().optional(),
});

const quickSetupSchema = z.object({
  ...basePropertyFields,
  floors: z.array(
    z.object({
      name: z.string().trim().min(1),
      floorNumber: z.coerce.number().int(),
      rooms: z.array(
        z.object({
          roomNumber: z.string().trim().min(1),
          sharingCapacity: z.coerce.number().int().min(1).max(20),
          baseRent: positiveMoney,
          amenities: z.string().nullable().optional(),
        })
      ),
    })
  ),
});

export async function listProperties(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const includeArchived = parseOptionalBool(req.query.includeArchived) ?? false;
  res.json(await propertyService.listProperties(tenantId, includeArchived));
}

export async function createProperty(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const body = validateBody(propertySchema, req.body);
  res.json(await propertyService.createProperty(tenantId, body));
}

export async function quickSetup(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const body = validateBody(quickSetupSchema, req.body);
  res.json(await propertyService.quickSetup(tenantId, body));
}

export async function updateProperty(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const id = parseRequiredInt(req.params.id);
  await assertPropertyOwnedByTenant(tenantId, id);
  const body = validateBody(propertySchema, req.body);
  res.json(await propertyService.updateProperty(id, body));
}

export async function createFloor(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const propertyId = parseRequiredInt(req.params.propertyId, 'propertyId');
  await assertPropertyOwnedByTenant(tenantId, propertyId);
  const body = validateBody(floorSchema, req.body);
  res.json(await propertyService.createFloor(propertyId, body.name, body.floorNumber));
}

export async function duplicateFloor(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const floorId = parseRequiredInt(req.params.floorId, 'floorId');
  await assertFloorOwnedByTenant(tenantId, floorId);
  const body = validateBody(duplicateFloorSchema, req.body);
  res.json(await propertyService.duplicateFloor(floorId, body.name, body.floorNumber));
}

export async function createRoom(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const floorId = parseRequiredInt(req.params.floorId, 'floorId');
  await assertFloorOwnedByTenant(tenantId, floorId);
  const body = validateBody(roomSchema, req.body);
  const autoBeds =
    body.autoCreateBeds === null || body.autoCreateBeds === undefined ? true : body.autoCreateBeds;
  res.json(
    await propertyService.createRoom(
      floorId,
      body.roomNumber,
      body.sharingCapacity,
      body.baseRent,
      body.amenities,
      autoBeds
    )
  );
}

export async function bulkAddRooms(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const floorId = parseRequiredInt(req.params.floorId, 'floorId');
  await assertFloorOwnedByTenant(tenantId, floorId);
  const body = validateBody(bulkRoomsSchema, req.body);
  res.json(await propertyService.bulkAddRooms(floorId, body));
}

export async function updateRoomCapacity(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const roomId = parseRequiredInt(req.params.roomId, 'roomId');
  await assertRoomOwnedByTenant(tenantId, roomId);
  const body = validateBody(updateRoomCapacitySchema, req.body);
  res.json(
    await propertyService.updateRoomCapacity(roomId, body.sharingCapacity, body.baseRent, body.amenities)
  );
}

export async function duplicateRoom(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const roomId = parseRequiredInt(req.params.roomId, 'roomId');
  await assertRoomOwnedByTenant(tenantId, roomId);
  const body = validateBody(duplicateRoomSchema, req.body);
  res.json(await propertyService.duplicateRoom(roomId, body.roomNumber));
}

export async function createBed(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const roomId = parseRequiredInt(req.params.roomId, 'roomId');
  await assertRoomOwnedByTenant(tenantId, roomId);
  const body = validateBody(bedSchema, req.body);
  res.json(await propertyService.createBed(roomId, body.bedLabel));
}

export async function updateBedStatus(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const bedId = parseRequiredInt(req.params.bedId, 'bedId');
  await assertBedOwnedByTenant(tenantId, bedId);
  const body = validateBody(bedStatusSchema, req.body);
  res.json(await propertyService.updateBedStatus(bedId, body.status, body.reason, body.archived));
}

export async function getBedMap(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const propertyId = parseOptionalInt(req.query.propertyId);
  const floorId = parseOptionalInt(req.query.floorId);
  if (propertyId !== null) await assertPropertyOwnedByTenant(tenantId, propertyId);
  if (floorId !== null) await assertFloorOwnedByTenant(tenantId, floorId);
  res.json(await propertyService.getBedMap(tenantId, propertyId, floorId));
}

export async function previewCsv(req: Request, res: Response) {
  const body = validateBody(csvImportSchema, req.body);
  res.json(propertyService.previewCsvImport(body.csvContent));
}

export async function commitCsv(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const body = validateBody(csvImportSchema, req.body);
  res.json(await propertyService.commitCsvImport(tenantId, body.csvContent));
}
