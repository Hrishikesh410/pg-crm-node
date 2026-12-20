import { z } from 'zod';
import { ApiError } from './apiError.js';

export function validateBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join('.') : 'body';
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    throw ApiError.validation(fieldErrors);
  }
  return result.data;
}

export function parseOptionalInt(val: unknown): number | null {
  if (val === undefined || val === null || val === '') return null;
  const n = Number.parseInt(String(val), 10);
  if (Number.isNaN(n)) throw ApiError.badRequest(`Invalid integer value: ${val}`);
  return n;
}

export function parseRequiredInt(val: unknown, name = 'id'): number {
  const n = Number.parseInt(String(val), 10);
  if (Number.isNaN(n)) throw ApiError.badRequest(`Invalid ${name}: ${val}`);
  return n;
}

export function parseOptionalBool(val: unknown): boolean | null {
  if (val === undefined || val === null || val === '') return null;
  const s = String(val).trim().toLowerCase();
  if (s === 'true' || s === '1') return true;
  if (s === 'false' || s === '0') return false;
  return null;
}

export function parseOptionalString(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function parseOptionalEnum<T extends string>(
  val: unknown,
  allowed: readonly T[]
): T | null {
  const s = parseOptionalString(val);
  if (!s) return null;
  if (!allowed.includes(s as T)) {
    throw ApiError.badRequest(`Invalid value '${s}'. Allowed: ${allowed.join(', ')}`);
  }
  return s as T;
}

export const optionalDateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
  .nullable()
  .optional()
  .or(z.literal('').transform(() => null));

export const requiredDateStr = z
  .string({ required_error: 'Date is required' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

export const optionalNonEmptyStr = z
  .string()
  .nullable()
  .optional()
  .transform((v) => (v === undefined ? null : v));

export const positiveMoney = z.coerce
  .number({ required_error: 'Amount is required' })
  .refine((v) => Number.isFinite(v) && v >= 0.01, 'Must be at least 0.01');

export const nonNegativeMoney = z.coerce
  .number()
  .refine((v) => Number.isFinite(v) && v >= 0, 'Must be 0 or greater');
