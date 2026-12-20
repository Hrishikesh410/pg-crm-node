import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  TICKET_PRIORITY_VALUES,
  TICKET_STATUS_VALUES,
  type TicketPriority,
  type TicketStatus,
} from '../models/enums.js';
import { getOwner } from '../middleware/security.js';
import * as maintenanceService from '../services/maintenanceService.js';
import {
  parseOptionalEnum,
  parseOptionalInt,
  parseRequiredInt,
  validateBody,
} from '../utils/validate.js';

const createTicketSchema = z.object({
  propertyId: z.coerce.number().int(),
  floorId: z.coerce.number().int().nullable().optional(),
  roomId: z.coerce.number().int().nullable().optional(),
  title: z.string().trim().min(1, 'Title is required'),
  description: z.string().trim().min(1, 'Description is required'),
  priority: z.enum(TICKET_PRIORITY_VALUES as [TicketPriority, ...TicketPriority[]]).nullable().optional(),
  assignedStaff: z.string().nullable().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(TICKET_STATUS_VALUES as [TicketStatus, ...TicketStatus[]]).nullable().optional(),
  assignedStaff: z.string().nullable().optional(),
  remarks: z.string().nullable().optional(),
});

export async function list(req: Request, res: Response) {
  const propertyId = parseOptionalInt(req.query.propertyId);
  const roomId = parseOptionalInt(req.query.roomId);
  const priority = parseOptionalEnum(req.query.priority, TICKET_PRIORITY_VALUES);
  const status = parseOptionalEnum(req.query.status, TICKET_STATUS_VALUES);
  res.json(await maintenanceService.listTickets(propertyId, roomId, priority, status));
}

export async function create(req: Request, res: Response) {
  const owner = getOwner(req);
  const body = validateBody(createTicketSchema, req.body);
  res.json(await maintenanceService.createTicket(owner.name, body));
}

export async function updateStatus(req: Request, res: Response) {
  const owner = getOwner(req);
  const id = parseRequiredInt(req.params.id);
  const body = validateBody(updateStatusSchema, req.body);
  res.json(await maintenanceService.updateTicketStatus(id, owner.name, body));
}
