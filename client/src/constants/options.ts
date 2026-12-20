export const PAYMENT_METHODS = [
  { id: 'UPI', label: 'UPI', shortLabel: 'UPI' },
  { id: 'CASH', label: 'Cash', shortLabel: 'Cash' },
  { id: 'BANK_TRANSFER', label: 'Bank Transfer', shortLabel: 'Bank' },
  { id: 'CHEQUE', label: 'Cheque', shortLabel: 'Cheque' },
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]['id'];

export const BOOKING_STATUSES = [
  'ENQUIRY',
  'BOOKED',
  'CONFIRMED',
  'MOVED_IN',
  'CANCELLED',
  'NO_SHOW',
  'EXPIRED',
] as const;

export const INVOICE_STATUSES = [
  'DRAFT',
  'ISSUED',
  'PARTIALLY_PAID',
  'PAID',
  'OVERDUE',
  'VOID',
] as const;

export const EXPENSE_CATEGORIES = [
  'ELECTRICITY',
  'WI_FI',
  'CLEANING',
  'REPAIRS',
  'STAFF_SALARY',
  'OTHER',
] as const;

export const MAINTENANCE_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'] as const;
export const MAINTENANCE_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
