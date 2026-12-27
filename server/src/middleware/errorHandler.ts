import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { ApiError } from '../utils/apiError.js';

interface MysqlError extends Error {
  code?: string;
  errno?: number;
  sqlMessage?: string;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ApiError) {
    const body: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      status: err.status,
      code: err.code,
      message: err.message,
    };
    if (err.errors) {
      body.errors = err.errors;
    }
    res.status(err.status).json(body);
    return;
  }

  if (err instanceof multer.MulterError) {
    const isTooLarge = err.code === 'LIMIT_FILE_SIZE';
    const status = isTooLarge ? 413 : 400;
    const code = isTooLarge ? 'PAYLOAD_TOO_LARGE' : 'BAD_REQUEST';
    const message = isTooLarge
      ? 'File is too large. Maximum allowed size is 5 MB.'
      : `File upload error: ${err.message}`;
    res.status(status).json({
      timestamp: new Date().toISOString(),
      status,
      code,
      message,
    });
    return;
  }

  const mysqlErr = err as MysqlError | undefined;
  if (mysqlErr && (mysqlErr.code === 'ER_DUP_ENTRY' || mysqlErr.code === 'ER_NO_REFERENCED_ROW_2' || mysqlErr.code === 'ER_ROW_IS_REFERENCED_2')) {
    const lower = (mysqlErr.sqlMessage || mysqlErr.message || '').toLowerCase();
    let userMessage = 'Database constraint violation: duplicate or invalid reference';
    if (lower.includes('uk_stays_one_active_per_bed') || lower.includes('active_bed_id')) {
      userMessage = 'This bed already has an active resident assigned.';
    } else if (lower.includes('uk_bookings_one_active_per_bed') || lower.includes('active_booking_bed_id')) {
      userMessage = 'This bed already has an active booking/reservation.';
    } else if (lower.includes('uk_invoices_stay_month') || (lower.includes('stay_id') && lower.includes('billing_month'))) {
      userMessage = 'An invoice already exists for this stay and billing month.';
    } else if (lower.includes('uk_elec_room_month') || (lower.includes('room_id') && lower.includes('billing_month'))) {
      userMessage = 'An electricity bill already exists for this room and billing period.';
    }
    res.status(409).json({
      timestamp: new Date().toISOString(),
      status: 409,
      code: 'CONFLICT',
      message: userMessage,
    });
    return;
  }

  console.error('Unhandled server exception:', err);
  res.status(500).json({
    timestamp: new Date().toISOString(),
    status: 500,
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred. Please try again later.',
  });
}
