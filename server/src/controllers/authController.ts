import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { env } from '../config/env.js';
import { execute, query, queryOne, withTransaction } from '../db/pool.js';
import { loginRateLimiter } from '../middleware/loginRateLimiter.js';
import {
  getOwner,
  getTenantId,
  isBrandingAdmin,
  isDemoUser,
  resolveTenantId,
  type OwnerRecord,
} from '../middleware/security.js';
import {
  getTenantBranding,
  initializeTenantBrandingForNewOrg,
  type TenantBrandingDto,
} from '../services/brandingService.js';
import { ApiError } from '../utils/apiError.js';
import { validateBody } from '../utils/validate.js';

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().min(1, 'Email is required').email('Invalid email format').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password cannot exceed 128 characters'),
  phone: z.string().trim().max(20).optional().nullable(),
  organizationName: z.string().trim().max(80).optional().nullable(),
  inviteCode: z.string().trim().max(64).optional().nullable(),
});

const createTeamMemberSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().min(1, 'Email is required').email('Invalid email format').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password cannot exceed 128 characters'),
  phone: z.string().trim().max(20).optional().nullable(),
  role: z.enum(['STAFF', 'WARDEN', 'MANAGER', 'ADMIN']).default('WARDEN'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be between 8 and 128 characters')
    .max(128, 'New password must be between 8 and 128 characters'),
});

/**
 * Extracts the client IP strictly from Express's `req.ip`, which already respects
 * the configured `trust proxy` boundary (preventing X-Forwarded-For spoofing).
 */
export function extractClientIp(req: Request): string {
  const raw = (req.ip || req.socket?.remoteAddress || '').trim();
  if (!raw) return 'unknown';
  return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
}

function toOwnerDto(owner: OwnerRecord, branding?: TenantBrandingDto) {
  const tenantId = resolveTenantId(owner);
  const role = (owner.role || 'ADMIN').toUpperCase();
  return {
    id: Number(owner.id),
    tenantId,
    name: owner.name,
    email: owner.email,
    phone: owner.phone ?? null,
    role,
    canManageBranding: isBrandingAdmin(owner),
    isDemoAccount: isDemoUser(owner),
    ...(branding ? { branding } : {}),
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

export async function healthDb(_req: Request, res: Response) {
  await queryOne('SELECT 1 AS ok');
  res.json({ status: 'UP', database: 'CONNECTED' });
}

export function csrf(req: Request, res: Response) {
  res.json({
    token: req.csrfTokenValue ?? '',
    headerName: 'X-XSRF-TOKEN',
  });
}

export function authConfig(_req: Request, res: Response) {
  res.json({
    registrationEnabled: env.registrationEnabled,
    inviteCodeRequired: Boolean(env.registrationInviteCode),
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
    'SELECT id, tenant_id, name, email, password_hash, phone, active, role FROM owners WHERE LOWER(email) = LOWER(?) AND active = TRUE',
    [normalizedEmail]
  );

  const passwordOk = owner ? await bcrypt.compare(body.password, owner.password_hash) : false;
  if (!owner || !passwordOk) {
    loginRateLimiter.recordFailure(clientIp, normalizedEmail);
    throw ApiError.unauthorized('Invalid email or password');
  }

  loginRateLimiter.recordSuccess(clientIp, normalizedEmail);

  await establishOwnerSession(req, owner);
  const branding = await getTenantBranding(resolveTenantId(owner));

  res.json(toOwnerDto(owner, branding));
}

export async function register(req: Request, res: Response) {
  if (!env.registrationEnabled) {
    throw ApiError.forbidden('Public registration is disabled on this server.');
  }

  const clientIp = extractClientIp(req);
  const body = validateBody(registerSchema, req.body);
  const normalizedEmail = body.email.trim().toLowerCase();

  const retryAfter = loginRateLimiter.getRetryAfterSeconds(clientIp, `register:${normalizedEmail}`);
  if (retryAfter > 0) {
    res.setHeader('Retry-After', String(retryAfter));
    throw ApiError.tooManyRequests('Too many registration attempts. Please try again later.');
  }

  if (env.registrationInviteCode && body.inviteCode?.trim() !== env.registrationInviteCode) {
    loginRateLimiter.recordFailure(clientIp, `register:${normalizedEmail}`);
    throw ApiError.forbidden('A valid invite code is required to register a new PG workspace.');
  }

  const hasLetter = /[a-zA-Z]/.test(body.password);
  const hasDigit = /\d/.test(body.password);
  if (!hasLetter || !hasDigit) {
    throw ApiError.badRequest('Password must include at least one letter and one number.');
  }

  const existing = await queryOne<{ id: number }>(
    'SELECT id FROM owners WHERE LOWER(email) = LOWER(?)',
    [normalizedEmail]
  );
  if (existing) {
    throw ApiError.conflict('An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(body.password, 10);

  const { owner, branding } = await withTransaction(async (conn) => {
    const insertRes = await execute(
      'INSERT INTO owners (name, email, password_hash, phone, active, role) VALUES (?, ?, ?, ?, TRUE, ?)',
      [body.name.trim(), normalizedEmail, passwordHash, body.phone?.trim() || null, 'ADMIN'],
      conn
    );
    const ownerId = Number(insertRes.insertId);
    await execute('UPDATE owners SET tenant_id = ? WHERE id = ?', [ownerId, ownerId], conn);

    const createdOwner: OwnerRecord = {
      id: ownerId,
      tenant_id: ownerId,
      name: body.name.trim(),
      email: normalizedEmail,
      password_hash: passwordHash,
      phone: body.phone?.trim() || null,
      active: true,
      role: 'ADMIN',
    };

    const createdBranding = await initializeTenantBrandingForNewOrg(
      ownerId,
      body.organizationName || undefined,
      conn
    );

    return { owner: createdOwner, branding: createdBranding };
  });

  await establishOwnerSession(req, owner);
  res.status(201).json(toOwnerDto(owner, branding));
}

export async function listTeamMembers(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const rows = await query<OwnerRecord>(
    'SELECT id, tenant_id, name, email, phone, active, role FROM owners WHERE tenant_id = ? ORDER BY id ASC',
    [tenantId]
  );
  res.json(rows.map((r) => toOwnerDto(r)));
}

export async function createTeamMember(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const body = validateBody(createTeamMemberSchema, req.body);
  const normalizedEmail = body.email.trim().toLowerCase();

  const existing = await queryOne<{ id: number }>(
    'SELECT id FROM owners WHERE LOWER(email) = LOWER(?)',
    [normalizedEmail]
  );
  if (existing) {
    throw ApiError.conflict('A user with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(body.password, 10);
  const insertRes = await execute(
    'INSERT INTO owners (tenant_id, name, email, password_hash, phone, active, role) VALUES (?, ?, ?, ?, ?, TRUE, ?)',
    [tenantId, body.name.trim(), normalizedEmail, passwordHash, body.phone?.trim() || null, body.role]
  );

  const created = await queryOne<OwnerRecord>(
    'SELECT id, tenant_id, name, email, password_hash, phone, active, role FROM owners WHERE id = ?',
    [insertRes.insertId]
  );
  res.status(201).json(toOwnerDto(created!));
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

export async function me(req: Request, res: Response) {
  const owner = getOwner(req);
  const branding = await getTenantBranding(resolveTenantId(owner));
  res.json(toOwnerDto(owner, branding));
}

export async function logout(req: Request, res: Response) {
  await new Promise<void>((resolve) => {
    req.session.destroy(() => resolve());
  });
  res.clearCookie(env.sessionCookieName, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
  });
  res.json({ message: 'Logged out successfully' });
}
