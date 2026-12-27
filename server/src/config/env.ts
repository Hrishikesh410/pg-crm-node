import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

// Load .env from repo root or server dir if present
dotenv.config({ path: path.join(repoRoot, '.env') });
dotenv.config({ path: path.join(repoRoot, 'server', '.env') });

function parseBool(val: string | undefined, fallback: boolean): boolean {
  if (val === undefined || val === '') return fallback;
  return ['true', '1', 'yes'].includes(val.trim().toLowerCase());
}

function parseOptionalBool(val: string | undefined): boolean | undefined {
  if (val === undefined || val.trim() === '') return undefined;
  const normalized = val.trim().toLowerCase();
  if (['true', '1', 'yes'].includes(normalized)) return true;
  if (['false', '0', 'no'].includes(normalized)) return false;
  return undefined;
}

function parseIntOr(val: string | undefined, fallback: number): number {
  if (val === undefined || val === '') return fallback;
  const n = Number.parseInt(val, 10);
  return Number.isNaN(n) ? fallback : n;
}

/**
 * Trusted proxy assumptions:
 * - Production (Railway): Nginx (client/nginx.conf.template) resolves the real client IP via
 *   real_ip_recursive against Railway's private edge ranges and overwrites X-Forwarded-For with
 *   a single verified $remote_addr. Express therefore trusts exactly 1 hop (Nginx) by default.
 * - Non-production (local dev): No reverse proxy is assumed by default (false), so direct requests
 *   cannot spoof X-Forwarded-For. Set TRUST_PROXY=1 if running locally behind Nginx.
 * - Unrestricted TRUST_PROXY=true is disallowed in production.
 */
function parseTrustProxy(
  val: string | undefined,
  isProduction: boolean
): { value: number | false; invalidOrUnrestricted: boolean } {
  if (val === undefined || val.trim() === '') {
    return { value: isProduction ? 1 : false, invalidOrUnrestricted: false };
  }
  const normalized = val.trim().toLowerCase();
  if (normalized === 'false' || normalized === '0') {
    return { value: false, invalidOrUnrestricted: false };
  }
  if (normalized === 'true') {
    return { value: isProduction ? 1 : false, invalidOrUnrestricted: true };
  }
  const hops = Number.parseInt(normalized, 10);
  if (!Number.isNaN(hops) && hops > 0 && String(hops) === normalized) {
    return { value: hops, invalidOrUnrestricted: false };
  }
  return { value: isProduction ? 1 : false, invalidOrUnrestricted: true };
}

const DEFAULT_DEV_SESSION_SECRET = 'pg-crm-session-secret-change-in-prod-2026';
const DEFAULT_DEV_OWNER_EMAIL = 'owner@pgcrm.local';
const DEFAULT_DEV_OWNER_PASSWORD = 'PgCrm@2026';
const DEFAULT_DEV_OWNER_NAME = 'Property Owner';
const DEFAULT_DEV_DB_HOST = '127.0.0.1';
const DEFAULT_DEV_DB_NAME = 'pg_crm';
const DEFAULT_DEV_DB_USER = 'pgcrm';
const DEFAULT_DEV_DB_PASSWORD = 'pgcrm_pass_2026';

const MIN_PROD_OWNER_PASSWORD_LENGTH = 12;

const KNOWN_DISALLOWED_OWNER_PASSWORDS = new Set([
  DEFAULT_DEV_OWNER_PASSWORD.toLowerCase(),
  'pgcrm_pass_2026',
  'password',
  'password123',
  'password@123',
  'password@2026',
  'admin123',
  'admin@123',
  'admin@2026',
  'owner@123',
  'owner@2026',
  'changeme',
  'changeme123',
  'changeme@123',
  'qwerty123',
  '12345678',
  '123456789012',
]);

function firstNonEmpty(...values: Array<string | undefined>): string {
  for (const v of values) {
    if (v !== undefined && v.trim() !== '') return v.trim();
  }
  return '';
}

function firstDefinedNonEmptyRaw(...values: Array<string | undefined>): string {
  for (const v of values) {
    if (v !== undefined && v.length > 0) return v;
  }
  return '';
}

function parseStrictPort(
  val: string | undefined,
  fallback: number
): { port: number; invalid: boolean } {
  if (val === undefined || val.trim() === '') {
    return { port: fallback, invalid: false };
  }
  const trimmed = val.trim();
  if (!/^\d+$/.test(trimmed)) {
    return { port: Number.NaN, invalid: true };
  }
  const n = Number.parseInt(trimmed, 10);
  if (n < 1 || n > 65535) {
    return { port: n, invalid: true };
  }
  return { port: n, invalid: false };
}

/**
 * Supports:
 * - Individual DB_* env vars (local / Docker Compose)
 * - Railway MySQL native vars (MYSQLHOST, MYSQLPORT, MYSQLDATABASE, MYSQLUSER, MYSQLPASSWORD, MYSQL_URL)
 * - Spring-style DB_URL (jdbc:mysql://host:port/db?...)
 *
 * In production, localhost and development credential fallbacks are disabled so
 * incomplete or malformed database configuration fails fast at startup.
 */
function parseDbConfig(rawEnv: NodeJS.ProcessEnv, isProduction: boolean) {
  let host = firstNonEmpty(rawEnv.DB_HOST, rawEnv.MYSQLHOST) || (isProduction ? '' : DEFAULT_DEV_DB_HOST);
  const rawPort = firstNonEmpty(rawEnv.DB_PORT, rawEnv.MYSQLPORT);
  const parsedIndPort = parseStrictPort(rawPort, 3306);
  let port = parsedIndPort.port;
  let portInvalid = parsedIndPort.invalid;
  let database =
    firstNonEmpty(rawEnv.DB_NAME, rawEnv.MYSQLDATABASE, rawEnv.MYSQL_DATABASE) ||
    (isProduction ? '' : DEFAULT_DEV_DB_NAME);
  let user =
    firstNonEmpty(rawEnv.DB_USERNAME, rawEnv.DB_USER, rawEnv.MYSQLUSER, rawEnv.MYSQL_USER) ||
    (isProduction ? '' : DEFAULT_DEV_DB_USER);
  let password =
    firstDefinedNonEmptyRaw(rawEnv.DB_PASSWORD, rawEnv.MYSQLPASSWORD, rawEnv.MYSQL_PASSWORD) ||
    (isProduction ? '' : DEFAULT_DEV_DB_PASSWORD);
  let urlInvalid = false;

  const dbUrl = firstNonEmpty(rawEnv.DB_URL, rawEnv.MYSQL_URL);
  if (dbUrl) {
    const cleaned = dbUrl.replace(/^jdbc:/i, '');
    try {
      const parsed = new URL(cleaned);
      const protocol = parsed.protocol.toLowerCase();
      if (protocol !== 'mysql:' && protocol !== 'mysql2:') {
        urlInvalid = true;
      } else {
        if (parsed.hostname) host = parsed.hostname;
        if (parsed.port) {
          const urlPort = parseStrictPort(parsed.port, 3306);
          port = urlPort.port;
          portInvalid = urlPort.invalid;
        }
        const rawDbPath = parsed.pathname ? parsed.pathname.replace(/^\/+/, '') : '';
        if (rawDbPath) {
          database = decodeURIComponent(rawDbPath);
        }
        if (parsed.username) {
          user = decodeURIComponent(parsed.username);
        }
        if (parsed.password) {
          password = decodeURIComponent(parsed.password);
        }
      }
    } catch {
      urlInvalid = true;
    }
  }

  return {
    host,
    port,
    portInvalid,
    urlInvalid,
    database,
    user,
    password,
    connectionLimit: Math.max(1, parseIntOr(rawEnv.DB_POOL_SIZE, 10)),
    allowPublicKeyRetrieval: parseBool(rawEnv.DB_ALLOW_PUBLIC_KEY_RETRIEVAL, true),
    ssl: parseBool(rawEnv.DB_SSL, false),
    sslRejectUnauthorized: parseBool(rawEnv.DB_SSL_REJECT_UNAUTHORIZED, true),
  };
}

export function buildEnv(rawEnv: NodeJS.ProcessEnv = process.env) {
  const rawUploadsDir = rawEnv.APP_UPLOADS_DIR || './server/uploads/resident-docs';
  const rawBrandingUploadsDir = rawEnv.BRANDING_UPLOADS_DIR || './server/uploads/branding-logos';
  const rawSameSite = (rawEnv.COOKIE_SAME_SITE || 'lax').trim().toLowerCase();
  const cookieSameSite: 'lax' | 'strict' | 'none' =
    rawSameSite === 'none' || rawSameSite === 'strict' ? rawSameSite : 'lax';

  const rawStorageDriver = (rawEnv.STORAGE_DRIVER || 'local').trim().toLowerCase();
  const storageDriverInvalid = rawStorageDriver !== 'local' && rawStorageDriver !== 's3';
  const storageDriver: 'local' | 's3' = rawStorageDriver === 's3' ? 's3' : 'local';

  const nodeEnv = rawEnv.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';

  const rawCookieSecure = rawEnv.COOKIE_SECURE?.trim();
  const parsedCookieSecure = parseOptionalBool(rawCookieSecure);
  const cookieSecureInvalid = Boolean(rawCookieSecure) && parsedCookieSecure === undefined;
  // Enforce Secure cookies in production by default; keep false in non-production for HTTP local dev.
  const cookieSecure = isProduction ? (parsedCookieSecure ?? true) : (parsedCookieSecure ?? false);

  // Production trusts 1 hop (Nginx forwarding boundary); local dev defaults to false (no proxy).
  const parsedTrustProxy = parseTrustProxy(rawEnv.TRUST_PROXY, isProduction);
  const trustProxy = parsedTrustProxy.value;
  const trustProxyInvalid = parsedTrustProxy.invalidOrUnrestricted;

  const parsedSeedEnabled = parseOptionalBool(rawEnv.SEED_ENABLED);
  const seedEnabledExplicit = parsedSeedEnabled !== undefined;
  // In production, seeding is never implicitly enabled; non-production keeps dev default (true).
  const seedEnabled = isProduction ? parsedSeedEnabled === true : (parsedSeedEnabled ?? true);

  // In production, never fall back to predictable dev owner credentials.
  const ownerEmail = isProduction
    ? (rawEnv.OWNER_EMAIL || '').trim()
    : (rawEnv.OWNER_EMAIL || '').trim() || DEFAULT_DEV_OWNER_EMAIL;
  const ownerPassword = isProduction
    ? (rawEnv.OWNER_PASSWORD ?? '')
    : rawEnv.OWNER_PASSWORD || DEFAULT_DEV_OWNER_PASSWORD;
  const ownerName = isProduction
    ? (rawEnv.OWNER_NAME || '').trim()
    : (rawEnv.OWNER_NAME || '').trim() || DEFAULT_DEV_OWNER_NAME;

  return {
    nodeEnv,
    isProduction,
    isTest: nodeEnv === 'test' || Boolean(rawEnv.VITEST),
    port: parseIntOr(rawEnv.SERVER_PORT || rawEnv.PORT, 8080),
    trustProxy,
    trustProxyInvalid,
    sessionSecret: isProduction
      ? (rawEnv.SESSION_SECRET ?? '')
      : rawEnv.SESSION_SECRET || DEFAULT_DEV_SESSION_SECRET,
    sessionCookieName: 'PG_CRM_SESSION',
    sessionMaxAgeMs: parseIntOr(rawEnv.SESSION_MAX_AGE_MS, 8 * 60 * 60 * 1000), // 8 hours
    cookieSecure,
    cookieSecureInvalid,
    cookieSameSite,
    corsAllowedOrigins: (rawEnv.CORS_ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    loginMaxAttempts: parseIntOr(rawEnv.LOGIN_MAX_ATTEMPTS, 5),
    loginWindowMinutes: parseIntOr(rawEnv.LOGIN_WINDOW_MINUTES, 15),
    // Secure by default: public registration is OFF in production unless explicitly enabled
    registrationEnabled: parseBool(rawEnv.REGISTRATION_ENABLED, !isProduction),
    registrationInviteCode: (rawEnv.REGISTRATION_INVITE_CODE || '').trim(),
    demoAccountEmail: (rawEnv.DEMO_ACCOUNT_EMAIL || '').trim().toLowerCase(),
    seedEnabledExplicit,
    seedEnabled,
    seedSampleData: parseBool(rawEnv.SEED_SAMPLE_DATA, false),
    ownerEmail,
    ownerPassword,
    ownerName,
    uploadsDir: path.isAbsolute(rawUploadsDir) ? rawUploadsDir : path.resolve(repoRoot, rawUploadsDir),
    brandingUploadsDir: path.isAbsolute(rawBrandingUploadsDir)
      ? rawBrandingUploadsDir
      : path.resolve(repoRoot, rawBrandingUploadsDir),
    storage: {
      driver: storageDriver,
      driverInvalid: storageDriverInvalid,
      s3Endpoint: (rawEnv.S3_ENDPOINT || rawEnv.AWS_ENDPOINT_URL_S3 || '').trim(),
      s3Bucket: (rawEnv.S3_BUCKET || rawEnv.BUCKET || '').trim(),
      s3Region: (rawEnv.S3_REGION || rawEnv.AWS_DEFAULT_REGION || 'auto').trim(),
      s3AccessKeyId: (rawEnv.S3_ACCESS_KEY_ID || rawEnv.AWS_ACCESS_KEY_ID || '').trim(),
      s3SecretAccessKey: (
        rawEnv.S3_SECRET_ACCESS_KEY ||
        rawEnv.AWS_SECRET_ACCESS_KEY ||
        ''
      ).trim(),
      s3ForcePathStyle: parseBool(rawEnv.S3_FORCE_PATH_STYLE, true),
      s3TimeoutMs: Math.max(1000, parseIntOr(rawEnv.S3_TIMEOUT_MS, 15000)),
    },
    db: parseDbConfig(rawEnv, isProduction),
  };
}

export type AppEnv = ReturnType<typeof buildEnv>;

export const env: AppEnv = buildEnv(process.env);

function validateProductionOwnerPassword(password: string): void {
  const normalized = password.trim().toLowerCase();
  if (KNOWN_DISALLOWED_OWNER_PASSWORDS.has(normalized)) {
    throw new Error(
      'FATAL: OWNER_PASSWORD must not use a default, development, or predictable password in production.'
    );
  }

  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);

  if (
    password.length < MIN_PROD_OWNER_PASSWORD_LENGTH ||
    !hasUpper ||
    !hasLower ||
    !hasDigit ||
    !hasSpecial
  ) {
    throw new Error(
      `FATAL: OWNER_PASSWORD must be at least ${MIN_PROD_OWNER_PASSWORD_LENGTH} characters long and include uppercase, lowercase, numeric, and special characters in production.`
    );
  }
}

/**
 * Validates critical security, seed, and storage settings in production so insecure
 * dev defaults cannot accidentally boot in public deployments.
 */
export function validateProductionConfig(config: AppEnv = env): void {
  if (!config.isProduction) return;

  if (
    !config.sessionSecret ||
    config.sessionSecret === DEFAULT_DEV_SESSION_SECRET ||
    config.sessionSecret.trim().length < 32
  ) {
    throw new Error(
      'FATAL: SESSION_SECRET must be set to a strong random value (at least 32 characters) in production.'
    );
  }

  if (config.cookieSecureInvalid || !config.cookieSecure) {
    throw new Error(
      'FATAL: COOKIE_SECURE must be true in production to protect session cookies over HTTPS.'
    );
  }

  if (config.trustProxyInvalid) {
    throw new Error(
      'FATAL: TRUST_PROXY must not be "true" or invalid in production; specify a finite hop count (default: 1 for Nginx).'
    );
  }

  if (config.db.urlInvalid) {
    throw new Error(
      'FATAL: Database connection URL (MYSQL_URL / DB_URL) is malformed or uses an unsupported protocol. Provide a valid mysql:// URL with properly URL-encoded credentials.'
    );
  }

  if (
    config.db.portInvalid ||
    !Number.isInteger(config.db.port) ||
    config.db.port < 1 ||
    config.db.port > 65535
  ) {
    throw new Error(
      'FATAL: Database port (DB_PORT / MYSQLPORT / MYSQL_URL) must be a valid integer between 1 and 65535 in production.'
    );
  }

  const missingDbFields: string[] = [];
  if (!config.db.host || !config.db.host.trim()) missingDbFields.push('host');
  if (!config.db.database || !config.db.database.trim()) missingDbFields.push('database');
  if (!config.db.user || !config.db.user.trim()) missingDbFields.push('user');
  if (!config.db.password || !config.db.password.trim()) missingDbFields.push('password');
  if (missingDbFields.length > 0) {
    throw new Error(
      `FATAL: Incomplete production database configuration (missing: ${missingDbFields.join(', ')}). Configure DB_*, MYSQL*, or MYSQL_URL.`
    );
  }

  if (config.db.password === DEFAULT_DEV_DB_PASSWORD) {
    throw new Error(
      'FATAL: Production database password must not use the default development credential.'
    );
  }

  if (!config.seedEnabledExplicit) {
    throw new Error(
      'FATAL: SEED_ENABLED must be explicitly set to "true" or "false" in production.'
    );
  }

  if (config.seedEnabled) {
    const missingSeedVars: string[] = [];
    if (!config.ownerEmail || !config.ownerEmail.trim()) missingSeedVars.push('OWNER_EMAIL');
    if (!config.ownerPassword || !config.ownerPassword.trim()) missingSeedVars.push('OWNER_PASSWORD');
    if (!config.ownerName || !config.ownerName.trim()) missingSeedVars.push('OWNER_NAME');
    if (missingSeedVars.length > 0) {
      throw new Error(
        `FATAL: SEED_ENABLED=true in production requires environment variables: ${missingSeedVars.join(', ')}`
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.ownerEmail.trim())) {
      throw new Error(
        'FATAL: OWNER_EMAIL must be a valid email address when SEED_ENABLED=true in production.'
      );
    }

    validateProductionOwnerPassword(config.ownerPassword);
  }

  if (config.storage.driverInvalid) {
    throw new Error('FATAL: STORAGE_DRIVER must be either "local" or "s3" in production.');
  }

  if (config.storage.driver === 's3') {
    const missing: string[] = [];
    if (!config.storage.s3Endpoint) missing.push('S3_ENDPOINT');
    if (!config.storage.s3Bucket) missing.push('S3_BUCKET');
    if (!config.storage.s3AccessKeyId) missing.push('S3_ACCESS_KEY_ID');
    if (!config.storage.s3SecretAccessKey) missing.push('S3_SECRET_ACCESS_KEY');
    if (missing.length > 0) {
      throw new Error(
        `FATAL: STORAGE_DRIVER=s3 requires environment variables: ${missing.join(', ')}`
      );
    }

    try {
      const endpointUrl = new URL(config.storage.s3Endpoint);
      if (endpointUrl.protocol !== 'https:') {
        throw new Error('non-https');
      }
    } catch {
      throw new Error(
        'FATAL: S3_ENDPOINT must be a valid https:// URL when STORAGE_DRIVER=s3 in production.'
      );
    }
  }
}
