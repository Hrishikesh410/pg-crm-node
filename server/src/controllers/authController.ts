import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { execute, queryOne } from '../db/pool.js';
import { loginRateLimiter } from '../middleware/loginRateLimiter.js';
import { getOwner, type OwnerRecord } from '../middleware/security.js';
import { ApiError } from '../utils/apiError.js';
import { validateBody } from '../utils/validate.js';

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be between 8 and 128 characters')
    .max(128, 'New password must be between 8 and 128 characters'),
});

function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function toOwnerDto(owner: OwnerRecord) {
  return {
    id: Number(owner.id),
    name: owner.name,
    email: owner.email,
    phone: owner.phone ?? null,
  };
}

function establishOwnerSession(req: Request, owner: OwnerRecord): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.ownerId = Number(owner.id);
      req.session.ownerEmail = owner.email;
      req.session.ownerName = owner.name;
      req.session.save((saveErr) => {
        if (saveErr) return reject(saveErr);
        resolve();
      });
    });
  });
}

export function health(_req: Request, res: Response) {
  res.json({ status: 'UP', service: 'PG CRM' });
}

export function csrf(req: Request, res: Response) {
  res.json({
    token: req.csrfTokenValue ?? '',
    headerName: 'X-XSRF-TOKEN',
  });
}

export async function login(req: Request, res: Response) {
  const body = validateBody(loginSchema, req.body);
  const normalizedEmail = body.email.trim().toLowerCase();
  const clientIp = extractClientIp(req);

  const retryAfter = loginRateLimiter.getRetryAfterSeconds(clientIp, normalizedEmail);
  if (retryAfter > 0) {
    res.setHeader('Retry-After', String(retryAfter));
    throw ApiError.tooManyRequests(
      `Too many failed login attempts. Please wait ${Math.max(1, Math.ceil(retryAfter / 60))} minute(s) and try again.`
    );
  }

  const owner = await queryOne<OwnerRecord>(
    'SELECT id, name, email, password_hash, phone, active FROM owners WHERE LOWER(email) = LOWER(?) AND active = TRUE',
    [normalizedEmail]
  );

  const passwordOk = owner ? await bcrypt.compare(body.password, owner.password_hash) : false;
  if (!owner || !passwordOk) {
    loginRateLimiter.recordFailure(clientIp, normalizedEmail);
    throw ApiError.unauthorized('Invalid email or password');
  }

  loginRateLimiter.recordSuccess(clientIp, normalizedEmail);

  await establishOwnerSession(req, owner);

  res.json(toOwnerDto(owner));
}

export async function changePassword(req: Request, res: Response) {
  const owner = getOwner(req);
  const body = validateBody(changePasswordSchema, req.body);

  const currentMatches = await bcrypt.compare(body.currentPassword, owner.password_hash);
  if (!currentMatches) {
    throw ApiError.badRequest('Current password is incorrect.');
  }

  const hasLetter = /[a-zA-Z]/.test(body.newPassword);
  const hasDigit = /\d/.test(body.newPassword);
  if (!hasLetter || !hasDigit) {
    throw ApiError.badRequest('New password must include at least one letter and one number.');
  }

  const sameAsOld = await bcrypt.compare(body.newPassword, owner.password_hash);
  if (sameAsOld) {
    throw ApiError.badRequest('New password must be different from your current password.');
  }

  const newHash = await bcrypt.hash(body.newPassword, 10);
  await execute('UPDATE owners SET password_hash = ? WHERE id = ?', [newHash, owner.id]);

  await establishOwnerSession(req, owner);

  res.json({ message: 'Password updated successfully.' });
}

export function me(req: Request, res: Response) {
  res.json(toOwnerDto(getOwner(req)));
}

export async function logout(req: Request, res: Response) {
  await new Promise<void>((resolve) => {
    req.session.destroy(() => resolve());
  });
  res.clearCookie('PG_CRM_SESSION', { path: '/' });
  res.json({ message: 'Logged out successfully' });
}
