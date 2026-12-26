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

/**
 * Supports either individual DB_* env vars OR Spring-style DB_URL (jdbc:mysql://host:port/db?...)
 * so existing Docker / AWS .env.prod files work without changes.
 */
function parseDbConfig() {
  let host = process.env.DB_HOST || '127.0.0.1';
  let port = parseIntOr(process.env.DB_PORT, 3306);
  let database = process.env.DB_NAME || process.env.MYSQL_DATABASE || 'pg_crm';

  const dbUrl = process.env.DB_URL;
  if (dbUrl) {
    const cleaned = dbUrl.replace(/^jdbc:/, '');
    try {
      const parsed = new URL(cleaned);
      if (parsed.hostname) host = parsed.hostname;
      if (parsed.port) port = Number.parseInt(parsed.port, 10);
      if (parsed.pathname && parsed.pathname.length > 1) {
        database = parsed.pathname.replace(/^\//, '');
      }
    } catch {
      // Fallback to individual env vars
    }
  }

  return {
    host,
    port,
    database,
    user: process.env.DB_USERNAME || process.env.DB_USER || process.env.MYSQL_USER || 'pgcrm',
    password: process.env.DB_PASSWORD ?? process.env.MYSQL_PASSWORD ?? 'pgcrm_pass_2026',
    connectionLimit: parseIntOr(process.env.DB_POOL_SIZE, 10),
    allowPublicKeyRetrieval: parseBool(process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL, true),
  };
}

const rawUploadsDir = process.env.APP_UPLOADS_DIR || './server/uploads/resident-docs';
const rawBrandingUploadsDir = process.env.BRANDING_UPLOADS_DIR || './server/uploads/branding-logos';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseIntOr(process.env.SERVER_PORT || process.env.PORT, 8080),
  sessionSecret: process.env.SESSION_SECRET || 'pg-crm-session-secret-change-in-prod-2026',
  sessionCookieName: 'PG_CRM_SESSION',
  sessionMaxAgeMs: parseIntOr(process.env.SESSION_MAX_AGE_MS, 8 * 60 * 60 * 1000), // 8 hours
  cookieSecure: parseBool(process.env.COOKIE_SECURE, false),
  corsAllowedOrigins: (process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  loginMaxAttempts: parseIntOr(process.env.LOGIN_MAX_ATTEMPTS, 5),
  loginWindowMinutes: parseIntOr(process.env.LOGIN_WINDOW_MINUTES, 15),
  seedEnabled: parseBool(process.env.SEED_ENABLED, true),
  seedSampleData: parseBool(process.env.SEED_SAMPLE_DATA, false),
  ownerEmail: process.env.OWNER_EMAIL || 'owner@pgcrm.local',
  ownerPassword: process.env.OWNER_PASSWORD || 'PgCrm@2026',
  ownerName: process.env.OWNER_NAME || 'Property Owner',
  uploadsDir: path.isAbsolute(rawUploadsDir) ? rawUploadsDir : path.resolve(repoRoot, rawUploadsDir),
  brandingUploadsDir: path.isAbsolute(rawBrandingUploadsDir)
    ? rawBrandingUploadsDir
    : path.resolve(repoRoot, rawBrandingUploadsDir),
  db: parseDbConfig(),
};
