import { execute, query, queryOne, withTransaction, type DbClient } from '../db/pool.js';
import { TicketPriority, TicketStatus } from '../models/enums.js';
import { ApiError } from '../utils/apiError.js';
import { normalizeTimestamp } from '../utils/date.js';

export interface CreateTicketCmd {
  propertyId: number;
  floorId?: number | null;
  roomId?: number | null;
  title: string;
  description: string;
  priority?: TicketPriority | null;
  assignedStaff?: string | null;
}

export interface UpdateTicketStatusCmd {
  status?: TicketStatus | null;
  assignedStaff?: string | null;
  remarks?: string | null;
}

export interface TicketDto {
  id: number;
  propertyId: number;
  propertyName: string;
  floorId: number | null;
  floorName: string | null;
  roomId: number | null;
  roomNumber: string | null;
  title: string;
  description: string;
  priority: TicketPriority;
  assignedStaff: string | null;
  status: TicketStatus;
  createdAt: string | null;
  updatedAt: string | null;
  statusHistory: Record<string, unknown>[];
}

interface TicketDetailRow {
  id: number;
  property_id: number;
  property_name: string;
  floor_id: number | null;
  floor_name: string | null;
  room_id: number | null;
  room_number: string | null;
  title: string;
  description: string;
  priority: TicketPriority;
  assigned_staff: string | null;
  status: TicketStatus;
  created_at: Date | string;
  updated_at: Date | string;
}

const TICKET_DETAIL_SELECT = `
  SELECT t.*, p.name AS property_name, fl.name AS floor_name, r.room_number
  FROM maintenance_tickets t
  JOIN properties p ON t.property_id = p.id
  LEFT JOIN floors fl ON t.floor_id = fl.id
  LEFT JOIN rooms r ON t.room_id = r.id
`;

async function toTicketDto(t: TicketDetailRow, conn?: DbClient): Promise<TicketDto> {
  const hist = await query<{
    id: number;
    from_status: string | null;
    to_status: string;
    remarks: string | null;
    changed_by: string | null;
    created_at: Date | string;
  }>(
    'SELECT * FROM maintenance_status_history WHERE ticket_id = ? ORDER BY created_at ASC, id ASC',
    [t.id],
    conn
  );

  return {
    id: Number(t.id),
    propertyId: Number(t.property_id),
    propertyName: t.property_name,
    floorId: t.floor_id !== null ? Number(t.floor_id) : null,
    floorName: t.floor_name ?? null,
    roomId: t.room_id !== null ? Number(t.room_id) : null,
    roomNumber: t.room_number ?? null,
    title: t.title,
    description: t.description,
    priority: t.priority,
    assignedStaff: t.assigned_staff ?? null,
    status: t.status,
    createdAt: normalizeTimestamp(t.created_at),
    updatedAt: normalizeTimestamp(t.updated_at),
    statusHistory: hist.map((h) => ({
      id: Number(h.id),
      fromStatus: h.from_status ?? null,
      toStatus: h.to_status,
      remarks: h.remarks ?? null,
      changedBy: h.changed_by ?? null,
      createdAt: normalizeTimestamp(h.created_at),
    })),
  };
}

export async function listTickets(
  tenantId: number,
  propertyId: number | null,
  roomId: number | null,
  priority: TicketPriority | null,
  status: TicketStatus | null
): Promise<TicketDto[]> {
  const rows = await query<TicketDetailRow>(
    `${TICKET_DETAIL_SELECT}
     WHERE p.owner_id = ?
       AND (? IS NULL OR p.id = ?)
       AND (? IS NULL OR r.id = ?)
       AND (? IS NULL OR t.priority = ?)
       AND (? IS NULL OR t.status = ?)
     ORDER BY t.created_at DESC`,
    [tenantId, propertyId, propertyId, roomId, roomId, priority, priority, status, status]
  );
  return Promise.all(rows.map((r) => toTicketDto(r)));
}

export async function createTicket(actorName: string, cmd: CreateTicketCmd): Promise<TicketDto> {
  return withTransaction(async (conn) => {
    const prop = await queryOne('SELECT id FROM properties WHERE id = ?', [cmd.propertyId], conn);
    if (!prop) throw ApiError.notFound('Property not found');

    let floorId = cmd.floorId ?? null;
    if (floorId !== null) {
      const floor = await queryOne('SELECT id FROM floors WHERE id = ?', [floorId], conn);
      if (!floor) throw ApiError.notFound('Floor not found');
    }

    const roomId = cmd.roomId ?? null;
    if (roomId !== null) {
      const room = await queryOne<{ id: number; floor_id: number }>(
        'SELECT id, floor_id FROM rooms WHERE id = ?',
        [roomId],
        conn
      );
      if (!room) throw ApiError.notFound('Room not found');
      if (floorId === null) floorId = Number(room.floor_id);
    }

    const res = await execute(
      `INSERT INTO maintenance_tickets (property_id, floor_id, room_id, title, description, priority, assigned_staff, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        cmd.propertyId,
        floorId,
        roomId,
        cmd.title.trim(),
        cmd.description.trim(),
        cmd.priority ?? TicketPriority.MEDIUM,
        cmd.assignedStaff ?? null,
        TicketStatus.OPEN,
      ],
      conn
    );

    await execute(
      `INSERT INTO maintenance_status_history (ticket_id, from_status, to_status, remarks, changed_by)
       VALUES (?, NULL, ?, 'Ticket created', ?)`,
      [res.insertId, TicketStatus.OPEN, actorName],
      conn
    );

    const row = await queryOne<TicketDetailRow>(`${TICKET_DETAIL_SELECT} WHERE t.id = ?`, [res.insertId], conn);
    return toTicketDto(row!, conn);
  });
}

export async function updateTicketStatus(
  id: number,
  actorName: string,
  cmd: UpdateTicketStatusCmd
): Promise<TicketDto> {
  return withTransaction(async (conn) => {
    const ticket = await queryOne<TicketDetailRow>(`${TICKET_DETAIL_SELECT} WHERE t.id = ?`, [id], conn);
    if (!ticket) throw ApiError.notFound('Maintenance ticket not found');

    const nextStaff = cmd.assignedStaff !== undefined ? cmd.assignedStaff : ticket.assigned_staff;
    const nextStatus = cmd.status ?? ticket.status;

    await execute(
      'UPDATE maintenance_tickets SET status = ?, assigned_staff = ? WHERE id = ?',
      [nextStatus, nextStaff, id],
      conn
    );

    if (cmd.status && cmd.status !== ticket.status) {
      await execute(
        `INSERT INTO maintenance_status_history (ticket_id, from_status, to_status, remarks, changed_by)
         VALUES (?, ?, ?, ?, ?)`,
        [
          id,
          ticket.status,
          cmd.status,
          cmd.remarks && cmd.remarks.trim() ? cmd.remarks : 'Status updated',
          actorName,
        ],
        conn
      );
    }

    const updated = await queryOne<TicketDetailRow>(`${TICKET_DETAIL_SELECT} WHERE t.id = ?`, [id], conn);
    return toTicketDto(updated!, conn);
  });
}
