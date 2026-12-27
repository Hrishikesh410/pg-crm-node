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

function parseIntOr(val: string | undefined, fallback: number): number {
  if (val === undefined || val === '') return fallback;
  const n = Number.parseInt(val, 10);
  return Number.isNaN(n) ? fallback : n;
}

const DEFAULT_DEV_SESSION_SECRET = 'pg-crm-session-secret-change-in-prod-2026';

/**
 * Supports:
 * - Individual DB_* env vars (local / Docker Compose)
 * - Railway MySQL native vars (MYSQLHOST, MYSQLPORT, MYSQLDATABASE, MYSQLUSER, MYSQLPASSWORD, MYSQL_URL)
 * - Spring-style DB_URL (jdbc:mysql://host:port/db?...)
 */
function parseDbConfig() {
  let host = process.env.DB_HOST || process.env.MYSQLHOST || '127.0.0.1';
  let port = parseIntOr(process.env.DB_PORT || process.env.MYSQLPORT, 3306);
  let database =
    process.env.DB_NAME || process.env.MYSQLDATABASE || process.env.MYSQL_DATABASE || 'pg_crm';
  let user =
    process.env.DB_USERNAME ||
    process.env.DB_USER ||
    process.env.MYSQLUSER ||
    process.env.MYSQL_USER ||
    'pgcrm';
  let password =
    process.env.DB_PASSWORD ??
    process.env.MYSQLPASSWORD ??
    process.env.MYSQL_PASSWORD ??
    'pgcrm_pass_2026';

  const dbUrl = process.env.DB_URL || process.env.MYSQL_URL;
  if (dbUrl) {
    const cleaned = dbUrl.replace(/^jdbc:/, '');
    try {
      const parsed = new URL(cleaned);
      if (parsed.hostname) host = parsed.hostname;
      if (parsed.port) port = Number.parseInt(parsed.port, 10);
      if (parsed.pathname && parsed.pathname.length > 1) {
        database = parsed.pathname.replace(/^\//, '');
      }
      if (parsed.username) user = decodeURIComponent(parsed.username);
      if (parsed.password) password = decodeURIComponent(parsed.password);
    } catch {
      // Fallback to individual env vars
    }
  }

  return {
    host,
    port,
    database,
    user,
    password,
    connectionLimit: parseIntOr(process.env.DB_POOL_SIZE, 10),
    allowPublicKeyRetrieval: parseBool(process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL, true),
  };
}

const rawUploadsDir = process.env.APP_UPLOADS_DIR || './server/uploads/resident-docs';
const rawBrandingUploadsDir = process.env.BRANDING_UPLOADS_DIR || './server/uploads/branding-logos';
const rawSameSite = (process.env.COOKIE_SAME_SITE || 'lax').trim().toLowerCase();
const cookieSameSite: 'lax' | 'strict' | 'none' =
  rawSameSite === 'none' || rawSameSite === 'strict' ? rawSameSite : 'lax';

const rawStorageDriver = (process.env.STORAGE_DRIVER || 'local').trim().toLowerCase();
const storageDriver: 'local' | 's3' = rawStorageDriver === 's3' ? 's3' : 'local';

const isProduction = (process.env.NODE_ENV || 'development') === 'production';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  isTest: (process.env.NODE_ENV || 'development') === 'test' || Boolean(process.env.VITEST),
  port: parseIntOr(process.env.SERVER_PORT || process.env.PORT, 8080),
  sessionSecret: process.env.SESSION_SECRET || DEFAULT_DEV_SESSION_SECRET,
  sessionCookieName: 'PG_CRM_SESSION',
  sessionMaxAgeMs: parseIntOr(process.env.SESSION_MAX_AGE_MS, 8 * 60 * 60 * 1000), // 8 hours
  cookieSecure: parseBool(process.env.COOKIE_SECURE, false),
  cookieSameSite,
  corsAllowedOrigins: (process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  loginMaxAttempts: parseIntOr(process.env.LOGIN_MAX_ATTEMPTS, 5),
  loginWindowMinutes: parseIntOr(process.env.LOGIN_WINDOW_MINUTES, 15),
  // Secure by default: public registration is OFF in production unless explicitly enabled
  registrationEnabled: parseBool(process.env.REGISTRATION_ENABLED, !isProduction),
  registrationInviteCode: (process.env.REGISTRATION_INVITE_CODE || '').trim(),
  demoAccountEmail: (process.env.DEMO_ACCOUNT_EMAIL || '').trim().toLowerCase(),
  seedEnabled: parseBool(process.env.SEED_ENABLED, true),
  seedSampleData: parseBool(process.env.SEED_SAMPLE_DATA, false),
  ownerEmail: process.env.OWNER_EMAIL || 'owner@pgcrm.local',
  ownerPassword: process.env.OWNER_PASSWORD || 'PgCrm@2026',
  ownerName: process.env.OWNER_NAME || 'Property Owner',
  uploadsDir: path.isAbsolute(rawUploadsDir) ? rawUploadsDir : path.resolve(repoRoot, rawUploadsDir),
  brandingUploadsDir: path.isAbsolute(rawBrandingUploadsDir)
    ? rawBrandingUploadsDir
    : path.resolve(repoRoot, rawBrandingUploadsDir),
  storage: {
    driver: storageDriver,
    s3Endpoint: (process.env.S3_ENDPOINT || process.env.AWS_ENDPOINT_URL_S3 || '').trim(),
    s3Bucket: (process.env.S3_BUCKET || process.env.BUCKET || '').trim(),
    s3Region: (process.env.S3_REGION || process.env.AWS_DEFAULT_REGION || 'auto').trim(),
    s3AccessKeyId: (process.env.S3_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || '').trim(),
    s3SecretAccessKey: (
      process.env.S3_SECRET_ACCESS_KEY ||
      process.env.AWS_SECRET_ACCESS_KEY ||
      ''
    ).trim(),
    s3ForcePathStyle: parseBool(process.env.S3_FORCE_PATH_STYLE, true),
  },
  db: parseDbConfig(),
};

/**
 * Validates critical security and storage settings in production so insecure
 * dev defaults cannot accidentally boot in public deployments.
 */
export function validateProductionConfig(config = env): void {
  if (!config.isProduction) return;

  if (!config.sessionSecret || config.sessionSecret === DEFAULT_DEV_SESSION_SECRET || config.sessionSecret.length < 32) {
    throw new Error(
      'FATAL: SESSION_SECRET must be set to a strong random value (at least 32 characters) in production.'
    );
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
  }
}
