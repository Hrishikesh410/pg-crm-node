import { queryOne } from '../db/pool.js';
import { ApiError } from './apiError.js';

export async function assertPropertyOwnedByTenant(tenantId: number, propertyId: number): Promise<void> {
  const row = await queryOne<{ id: number }>(
    'SELECT id FROM properties WHERE id = ? AND owner_id = ?',
    [propertyId, tenantId]
  );
  if (!row) throw ApiError.notFound('Property not found');
}

export async function assertFloorOwnedByTenant(tenantId: number, floorId: number): Promise<void> {
  const row = await queryOne<{ id: number }>(
    `SELECT fl.id
     FROM floors fl
     JOIN properties p ON fl.property_id = p.id
     WHERE fl.id = ? AND p.owner_id = ?`,
    [floorId, tenantId]
  );
  if (!row) throw ApiError.notFound('Floor not found');
}

export async function assertRoomOwnedByTenant(tenantId: number, roomId: number): Promise<void> {
  const row = await queryOne<{ id: number }>(
    `SELECT rm.id
     FROM rooms rm
     JOIN floors fl ON rm.floor_id = fl.id
     JOIN properties p ON fl.property_id = p.id
     WHERE rm.id = ? AND p.owner_id = ?`,
    [roomId, tenantId]
  );
  if (!row) throw ApiError.notFound('Room not found');
}

export async function assertBedOwnedByTenant(tenantId: number, bedId: number): Promise<void> {
  const row = await queryOne<{ id: number }>(
    `SELECT b.id
     FROM beds b
     JOIN rooms rm ON b.room_id = rm.id
     JOIN floors fl ON rm.floor_id = fl.id
     JOIN properties p ON fl.property_id = p.id
     WHERE b.id = ? AND p.owner_id = ?`,
    [bedId, tenantId]
  );
  if (!row) throw ApiError.notFound('Bed not found');
}

export async function assertResidentOwnedByTenant(tenantId: number, residentId: number): Promise<void> {
  const row = await queryOne<{ id: number }>(
    'SELECT id FROM residents WHERE id = ? AND owner_id = ?',
    [residentId, tenantId]
  );
  if (!row) throw ApiError.notFound('Resident not found');
}

export async function assertStayOwnedByTenant(tenantId: number, stayId: number): Promise<void> {
  const row = await queryOne<{ id: number }>(
    `SELECT s.id
     FROM stays s
     JOIN residents r ON s.resident_id = r.id
     WHERE s.id = ? AND r.owner_id = ?`,
    [stayId, tenantId]
  );
  if (!row) throw ApiError.notFound('Stay not found');
}

export async function assertBookingOwnedByTenant(tenantId: number, bookingId: number): Promise<void> {
  const row = await queryOne<{ id: number }>(
    `SELECT b.id
     FROM bookings b
     JOIN residents r ON b.resident_id = r.id
     WHERE b.id = ? AND r.owner_id = ?`,
    [bookingId, tenantId]
  );
  if (!row) throw ApiError.notFound('Booking not found');
}

export async function assertInvoiceOwnedByTenant(tenantId: number, invoiceId: number): Promise<void> {
  const row = await queryOne<{ id: number }>(
    `SELECT i.id
     FROM invoices i
     JOIN properties p ON i.property_id = p.id
     WHERE i.id = ? AND p.owner_id = ?`,
    [invoiceId, tenantId]
  );
  if (!row) throw ApiError.notFound('Invoice not found');
}

export async function assertPaymentOwnedByTenant(tenantId: number, paymentId: number): Promise<void> {
  const row = await queryOne<{ id: number }>(
    `SELECT pay.id
     FROM payments pay
     JOIN residents r ON pay.resident_id = r.id
     WHERE pay.id = ? AND r.owner_id = ?`,
    [paymentId, tenantId]
  );
  if (!row) throw ApiError.notFound('Payment not found');
}

export async function assertExpenseOwnedByTenant(tenantId: number, expenseId: number): Promise<void> {
  const row = await queryOne<{ id: number }>(
    `SELECT e.id
     FROM expenses e
     JOIN properties p ON e.property_id = p.id
     WHERE e.id = ? AND p.owner_id = ?`,
    [expenseId, tenantId]
  );
  if (!row) throw ApiError.notFound('Expense not found');
}

export async function assertTicketOwnedByTenant(tenantId: number, ticketId: number): Promise<void> {
  const row = await queryOne<{ id: number }>(
    `SELECT t.id
     FROM maintenance_tickets t
     JOIN properties p ON t.property_id = p.id
     WHERE t.id = ? AND p.owner_id = ?`,
    [ticketId, tenantId]
  );
  if (!row) throw ApiError.notFound('Maintenance ticket not found');
}
