export const BedStatus = {
  AVAILABLE: 'AVAILABLE',
  RESERVED: 'RESERVED',
  OCCUPIED: 'OCCUPIED',
  BLOCKED: 'BLOCKED',
} as const;
export type BedStatus = (typeof BedStatus)[keyof typeof BedStatus];

export const BookingStatus = {
  ENQUIRY: 'ENQUIRY',
  BOOKED: 'BOOKED',
  CONFIRMED: 'CONFIRMED',
  MOVED_IN: 'MOVED_IN',
  CANCELLED: 'CANCELLED',
  NO_SHOW: 'NO_SHOW',
  EXPIRED: 'EXPIRED',
} as const;
export type BookingStatus = (typeof BookingStatus)[keyof typeof BookingStatus];

export const TokenTransactionType = {
  RECEIPT: 'RECEIPT',
  REFUND: 'REFUND',
  DEDUCTION: 'DEDUCTION',
  FORFEIT: 'FORFEIT',
  ADJUSTED: 'ADJUSTED',
} as const;
export type TokenTransactionType = (typeof TokenTransactionType)[keyof typeof TokenTransactionType];

export const BookingCancelRefundMode = {
  FULL: 'FULL',
  PARTIAL: 'PARTIAL',
  FORFEIT: 'FORFEIT',
} as const;
export type BookingCancelRefundMode = (typeof BookingCancelRefundMode)[keyof typeof BookingCancelRefundMode];

export const ResidentStatus = {
  PROSPECT: 'PROSPECT',
  ACTIVE: 'ACTIVE',
  CHECKED_OUT: 'CHECKED_OUT',
  INACTIVE: 'INACTIVE',
} as const;
export type ResidentStatus = (typeof ResidentStatus)[keyof typeof ResidentStatus];

export const DocumentVerificationStatus = {
  PENDING: 'PENDING',
  SUBMITTED: 'SUBMITTED',
  VERIFIED: 'VERIFIED',
  REJECTED: 'REJECTED',
} as const;
export type DocumentVerificationStatus = (typeof DocumentVerificationStatus)[keyof typeof DocumentVerificationStatus];

export const StayStatus = {
  ACTIVE: 'ACTIVE',
  CHECKED_OUT: 'CHECKED_OUT',
} as const;
export type StayStatus = (typeof StayStatus)[keyof typeof StayStatus];

export const InvoiceStatus = {
  DRAFT: 'DRAFT',
  ISSUED: 'ISSUED',
  PARTIALLY_PAID: 'PARTIALLY_PAID',
  PAID: 'PAID',
  OVERDUE: 'OVERDUE',
  VOID: 'VOID',
} as const;
export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];

export const LineItemType = {
  RENT: 'RENT',
  ELECTRICITY: 'ELECTRICITY',
  OTHER: 'OTHER',
} as const;
export type LineItemType = (typeof LineItemType)[keyof typeof LineItemType];

export const PaymentMethod = {
  CASH: 'CASH',
  UPI: 'UPI',
  BANK_TRANSFER: 'BANK_TRANSFER',
  CHEQUE: 'CHEQUE',
} as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const PaymentStatus = {
  COMPLETED: 'COMPLETED',
  REVERSED: 'REVERSED',
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const DepositTransactionType = {
  RECEIVED: 'RECEIVED',
  DEDUCTION: 'DEDUCTION',
  REFUND: 'REFUND',
} as const;
export type DepositTransactionType = (typeof DepositTransactionType)[keyof typeof DepositTransactionType];

export const ExpenseCategory = {
  ELECTRICITY: 'ELECTRICITY',
  WI_FI: 'WI_FI',
  CLEANING: 'CLEANING',
  REPAIRS: 'REPAIRS',
  STAFF_SALARY: 'STAFF_SALARY',
  OTHER: 'OTHER',
} as const;
export type ExpenseCategory = (typeof ExpenseCategory)[keyof typeof ExpenseCategory];

export const TicketPriority = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  URGENT: 'URGENT',
} as const;
export type TicketPriority = (typeof TicketPriority)[keyof typeof TicketPriority];

export const TicketStatus = {
  OPEN: 'OPEN',
  IN_PROGRESS: 'IN_PROGRESS',
  RESOLVED: 'RESOLVED',
  CLOSED: 'CLOSED',
} as const;
export type TicketStatus = (typeof TicketStatus)[keyof typeof TicketStatus];

export const PAYMENT_METHOD_VALUES = Object.values(PaymentMethod);
export const EXPENSE_CATEGORY_VALUES = Object.values(ExpenseCategory);
export const BED_STATUS_VALUES = Object.values(BedStatus);
export const BOOKING_STATUS_VALUES = Object.values(BookingStatus);
export const BOOKING_CANCEL_REFUND_MODE_VALUES = Object.values(BookingCancelRefundMode);
export const RESIDENT_STATUS_VALUES = Object.values(ResidentStatus);
export const DOC_VERIFICATION_STATUS_VALUES = Object.values(DocumentVerificationStatus);
export const STAY_STATUS_VALUES = Object.values(StayStatus);
export const INVOICE_STATUS_VALUES = Object.values(InvoiceStatus);
export const LINE_ITEM_TYPE_VALUES = Object.values(LineItemType);
export const DEPOSIT_TX_TYPE_VALUES = Object.values(DepositTransactionType);
export const TICKET_PRIORITY_VALUES = Object.values(TicketPriority);
export const TICKET_STATUS_VALUES = Object.values(TicketStatus);
