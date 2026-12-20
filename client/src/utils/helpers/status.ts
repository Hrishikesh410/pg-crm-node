export function statusBadgeClass(status: string): string {
  switch (status) {
    case 'AVAILABLE':
    case 'ACTIVE':
    case 'PAID':
    case 'VERIFIED':
    case 'COMPLETED':
    case 'RESOLVED':
    case 'CONFIRMED':
    case 'MOVED_IN':
    case 'RECEIPT':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300';
    case 'OCCUPIED':
    case 'ISSUED':
    case 'IN_PROGRESS':
    case 'SUBMITTED':
    case 'ADJUSTED':
      return 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300';
    case 'RESERVED':
    case 'BOOKED':
    case 'PARTIALLY_PAID':
    case 'PENDING':
    case 'MEDIUM':
    case 'PROSPECT':
    case 'ENQUIRY':
    case 'REFUND':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';
    case 'OVERDUE':
    case 'HIGH':
    case 'URGENT':
    case 'REJECTED':
    case 'REVERSED':
    case 'VOID':
    case 'CANCELLED':
    case 'NO_SHOW':
    case 'EXPIRED':
    case 'FORFEIT':
    case 'DEDUCTION':
      return 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300';
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
}
