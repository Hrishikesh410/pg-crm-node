import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import session from 'express-session';
import cors from 'cors';
import helmet from 'helmet';
import { env } from '../config/env.js';
import { queryOne } from '../db/pool.js';
import { ApiError } from '../utils/apiError.js';

export type UserRole = 'ADMIN' | 'OWNER' | 'MANAGER' | 'WARDEN' | 'STAFF';

export interface OwnerRecord {
  id: number;
  tenant_id?: number | null;
  name: string;
  email: string;
  password_hash: string;
  phone: string | null;
  active: number | boolean;
  role?: UserRole | string;
}

declare module 'express-session' {
  interface SessionData {
    ownerId?: number;
    ownerEmail?: string;
    ownerName?: string;
  }
}

declare global {
  namespace Express {
    interface Request {
      currentOwner?: OwnerRecord;
      csrfTokenValue?: string;
    }
  }
}

export function createCorsMiddleware() {
  return cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (env.corsAllowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
    maxAge: 3600,
  });
}

export function createSecurityHeadersMiddleware() {
  const helmetMw = helmet({
    frameguard: { action: 'deny' },
    noSniff: true,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    contentSecurityPolicy: false,
  });

  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    helmetMw(req, res, next);
  };
}

export function createSessionMiddleware() {
  return session({
    name: env.sessionCookieName,
    secret: env.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: env.cookieSecure,
      sameSite: 'lax',
      maxAge: env.sessionMaxAgeMs,
      path: '/',
    },
  });
}

const CSRF_COOKIE_NAME = 'XSRF-TOKEN';
const CSRF_HEADER_NAME = 'x-xsrf-token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS', 'TRACE']);

/**
 * Spring Security-compatible Double-Submit Cookie CSRF protection:
 * - Ensures an `XSRF-TOKEN` non-HttpOnly cookie is present on every response.
 * - For mutating methods (POST, PUT, PATCH, DELETE), validates `X-XSRF-TOKEN` header
 *   matches the `XSRF-TOKEN` cookie, except for `/api/auth/login` (matching Spring config).
 */
export function csrfMiddleware(req: Request, res: Response, next: NextFunction): void {
  let cookieToken = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  if (!cookieToken || cookieToken.length < 16) {
    cookieToken = crypto.randomBytes(32).toString('hex');
    res.cookie(CSRF_COOKIE_NAME, cookieToken, {
      httpOnly: false,
      secure: env.cookieSecure,
      sameSite: 'lax',
      path: '/',
    });
  }
  req.csrfTokenValue = cookieToken;

  if (SAFE_METHODS.has(req.method) || req.path === '/api/auth/login') {
    return next();
  }

  const headerToken = req.headers[CSRF_HEADER_NAME];
  const headerStr = Array.isArray(headerToken) ? headerToken[0] : headerToken;

  if (!headerStr || headerStr !== cookieToken) {
    res.status(403).json({
      timestamp: new Date().toISOString(),
      status: 403,
      code: 'FORBIDDEN',
      message: 'Invalid or missing CSRF token.',
    });
    return;
  }

  next();
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const email = req.session?.ownerEmail;
    if (!email) {
      return next(ApiError.unauthorized('Authentication required'));
    }
    const owner = await queryOne<OwnerRecord>(
      'SELECT id, tenant_id, name, email, password_hash, phone, active, role FROM owners WHERE LOWER(email) = LOWER(?) AND active = TRUE',
      [email]
    );
    if (!owner) {
      return next(ApiError.unauthorized('Owner account not found'));
    }
    req.currentOwner = owner;
    next();
  } catch (err) {
    next(err);
  }
}

export function getOwner(req: Request): OwnerRecord {
  if (!req.currentOwner) {
    throw ApiError.unauthorized('Authentication required');
  }
  return req.currentOwner;
}

export function resolveTenantId(owner: OwnerRecord): number {
  return Number(owner.tenant_id ?? owner.id);
}

export function getTenantId(req: Request): number {
  return resolveTenantId(getOwner(req));
}

export function isBrandingAdmin(owner: OwnerRecord): boolean {
  const role = (owner.role || 'ADMIN').toUpperCase();
  return role === 'ADMIN' || role === 'OWNER';
}

export function requireBrandingAdmin(req: Request, _res: Response, next: NextFunction): void {
  const owner = getOwner(req);
  if (!isBrandingAdmin(owner)) {
    return next(ApiError.forbidden('Only PG administrators can modify workspace branding.'));
  }
  next();
}
