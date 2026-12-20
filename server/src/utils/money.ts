import { parseYearMonth, daysInMonth, compareDates } from './date.js';

/**
 * Exact 2-decimal money helpers using integer paise arithmetic (HALF_UP rounding),
 * matching Java BigDecimal MoneyUtils to the paisa (0.01).
 */
export function roundHalfUp(value: number): number {
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.floor(Math.abs(value) * 100 + 0.5 + 1e-10)) / 100;
}

export function scaleMoney(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const num = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(num)) return 0;
  const scaled = roundHalfUp(num);
  return Object.is(scaled, -0) ? 0 : scaled;
}

export function toPaise(value: number | string | null | undefined): number {
  return Math.round(scaleMoney(value) * 100);
}

export function fromPaise(paise: number): number {
  const v = paise / 100;
  return Object.is(v, -0) ? 0 : v;
}

export function addMoney(a: number | string | null | undefined, b: number | string | null | undefined): number {
  return fromPaise(toPaise(a) + toPaise(b));
}

export function subMoney(a: number | string | null | undefined, b: number | string | null | undefined): number {
  return fromPaise(toPaise(a) - toPaise(b));
}

export function formatMoney(value: number | string | null | undefined): string {
  return scaleMoney(value).toFixed(2);
}

/**
 * Splits total equally among n participants such that the sum of returned amounts
 * equals total EXACTLY to the paisa (0.01). Any remainder paise are distributed +0.01
 * to the first k participants.
 */
export function splitEquallyExact(total: number, count: number): number[] {
  if (count <= 0) {
    throw new Error('Count must be positive');
  }
  const totalPaise = toPaise(total);
  const basePaise = Math.floor(totalPaise / count);
  const remainder = totalPaise % count;

  const shares: number[] = [];
  for (let i = 0; i < count; i++) {
    shares.push(fromPaise(basePaise + (i < remainder ? 1 : 0)));
  }
  return shares;
}

export interface ProrationResult {
  amount: number;
  prorated: boolean;
  billableDays: number;
}

/**
 * Prorates monthly rent for mid-month joiners.
 * If moveInDate is in the target billingMonth and after the 1st, computes
 * monthlyRent * (daysInMonth - dayOfMonth + 1) / daysInMonth rounded HALF_UP to 2 decimals.
 */
export function calculateProratedRent(
  monthlyRent: number,
  moveInDate: string,
  billingMonth: string
): ProrationResult {
  const { year, month } = parseYearMonth(billingMonth);
  const totalDays = daysInMonth(year, month);
  const monthStart = `${billingMonth}-01`;
  const monthEnd = `${billingMonth}-${String(totalDays).padStart(2, '0')}`;

  if (compareDates(moveInDate, monthEnd) > 0) {
    return { amount: 0, prorated: true, billableDays: 0 };
  }
  if (compareDates(moveInDate, monthStart) <= 0) {
    return { amount: scaleMoney(monthlyRent), prorated: false, billableDays: totalDays };
  }

  const dayOfMonth = Number.parseInt(moveInDate.slice(8, 10), 10);
  const billableDays = totalDays - dayOfMonth + 1;
  const prorated = roundHalfUp((scaleMoney(monthlyRent) * billableDays) / totalDays);
  return { amount: prorated, prorated: true, billableDays };
}

export function roundToOneDecimal(value: number): number {
  const sign = value < 0 ? -1 : 1;
  const res = (sign * Math.floor(Math.abs(value) * 10 + 0.5 + 1e-10)) / 10;
  return Object.is(res, -0) ? 0 : res;
}
