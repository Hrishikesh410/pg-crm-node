import { appConfig } from '@/config';

export function formatCurrency(
  value: number | string | null | undefined,
  locale = appConfig.locale.locale,
  currency = appConfig.locale.currency
): string {
  const num = typeof value === 'string' ? parseFloat(value) : (value ?? 0);
  const safeNum = Number.isNaN(num) ? 0 : num;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeNum);
}

export function formatINR(value: number | string | null | undefined): string {
  return formatCurrency(value, appConfig.locale.locale, appConfig.locale.currency);
}
