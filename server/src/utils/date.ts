/**
 * Local date helpers operating on YYYY-MM-DD and YYYY-MM strings (Asia/Kolkata aware / local calendar),
 * matching Java LocalDate and YearMonth semantics without UTC drift.
 */

export function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayDate(): string {
  return formatLocalDate(new Date());
}

export function currentYearMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function parseYearMonth(ym: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(ym.trim());
  if (!match) {
    throw new Error(`Invalid billing month format: ${ym}. Expected YYYY-MM.`);
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  if (month < 1 || month > 12) {
    throw new Error(`Invalid month in ${ym}`);
  }
  return { year, month };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function yearMonthStart(ym: string): string {
  parseYearMonth(ym);
  return `${ym}-01`;
}

export function yearMonthEnd(ym: string): string {
  const { year, month } = parseYearMonth(ym);
  return `${ym}-${String(daysInMonth(year, month)).padStart(2, '0')}`;
}

export function minusMonths(ym: string, count: number): string {
  const { year, month } = parseYearMonth(ym);
  const d = new Date(year, month - 1 - count, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return formatLocalDate(dt);
}

export function daysBetween(startDateStr: string, endDateStr: string): number {
  const [y1, m1, d1] = startDateStr.split('-').map(Number);
  const [y2, m2, d2] = endDateStr.split('-').map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / 86_400_000);
}

export function compareDates(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function normalizeDateValue(val: string | Date | null | undefined): string | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'string') return val.slice(0, 10);
  return formatLocalDate(val);
}

export function normalizeTimestamp(val: string | Date | null | undefined): string | null {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) return val.toISOString();
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? String(val) : parsed.toISOString();
}
