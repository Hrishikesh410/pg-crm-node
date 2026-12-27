import crypto from 'crypto';
import path from 'path';
import { env } from '../config/env.js';
import { execute, queryOne, type DbClient } from '../db/pool.js';
import { ApiError } from '../utils/apiError.js';
import { normalizeTimestamp } from '../utils/date.js';
import {
  deleteStoredObject,
  getStoredObject,
  isStoredObjectPresentSync,
  logOrphanedStorageObject,
  putStoredObject,
} from './storageService.js';

export const MAX_LOGO_FILE_SIZE = 2 * 1024 * 1024; // 2 MB

const ALLOWED_LOGO_MIME_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export type ThemeMode = 'light' | 'dark';
export type ThemePreset = 'default' | 'suggested' | 'light' | 'dark' | 'custom';

export interface ThemeConfigurationJson {
  extractedColors?: string[];
  primaryHoverColor?: string;
  sidebarHoverColor?: string;
  sidebarTitleColor?: string;
  sidebarBorderColor?: string;
  sidebarMutedColor?: string;
  surfaceMutedColor?: string;
}

export interface TenantBrandingDto {
  id: number | null;
  tenantId: number;
  brandName: string;
  logoUrl: string | null;
  themeMode: ThemeMode;
  themePreset: ThemePreset;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  sidebarBackground: string;
  sidebarText: string;
  themeConfiguration: ThemeConfigurationJson;
  onboardingCompleted: boolean;
  needsOnboarding: boolean;
  hasCustomBranding: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface UpdateBrandingInput {
  brandName: string;
  themeMode: ThemeMode;
  themePreset?: ThemePreset;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  sidebarBackground: string;
  sidebarText: string;
  themeConfiguration?: ThemeConfigurationJson;
  onboardingCompleted?: boolean;
}

interface TenantBrandingRow {
  id: number;
  tenant_id: number;
  brand_name: string;
  logo_url: string | null;
  logo_storage_path: string | null;
  logo_content_type: string | null;
  logo_file_name: string | null;
  theme_mode: string;
  theme_preset: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  background_color: string;
  surface_color: string;
  text_color: string;
  muted_color: string;
  border_color: string;
  sidebar_background: string;
  sidebar_text: string;
  theme_configuration: string | ThemeConfigurationJson | null;
  onboarding_completed: number | boolean;
  created_at: Date | string;
  updated_at: Date | string;
}

export const DEFAULT_BRANDING_VALUES = {
  brandName: 'PG CRM',
  themeMode: 'light' as ThemeMode,
  themePreset: 'default' as ThemePreset,
  primaryColor: '#C24D33',
  secondaryColor: '#1E8393',
  accentColor: '#0F3941',
  backgroundColor: '#FAF7F2',
  surfaceColor: '#FFFFFF',
  textColor: '#0F172A',
  mutedColor: '#64748B',
  borderColor: '#E2E8E9',
  sidebarBackground: '#F0F8F9',
  sidebarText: '#16444D',
};

export function sanitizeBrandName(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 2 || cleaned.length > 80) {
    throw ApiError.badRequest('Brand name must be between 2 and 80 characters.');
  }
  return cleaned;
}

export function validateHexColor(value: string, fieldName: string): string {
  const trimmed = (value ?? '').trim();
  if (!HEX_COLOR_REGEX.test(trimmed)) {
    throw ApiError.badRequest(`${fieldName} must be a valid 6-digit hex color (e.g. #2563EB).`);
  }
  return trimmed.toUpperCase();
}

export function sanitizeThemeConfiguration(
  raw: unknown
): ThemeConfigurationJson {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const src = raw as Record<string, unknown>;
  const safe: ThemeConfigurationJson = {};

  if (Array.isArray(src.extractedColors)) {
    safe.extractedColors = src.extractedColors
      .filter((c): c is string => typeof c === 'string' && HEX_COLOR_REGEX.test(c.trim()))
      .slice(0, 8)
      .map((c) => c.trim().toUpperCase());
  }

  const optionalHexFields: Array<keyof Omit<ThemeConfigurationJson, 'extractedColors'>> = [
    'primaryHoverColor',
    'sidebarHoverColor',
    'sidebarTitleColor',
    'sidebarBorderColor',
    'sidebarMutedColor',
    'surfaceMutedColor',
  ];

  for (const field of optionalHexFields) {
    const val = src[field];
    if (typeof val === 'string' && HEX_COLOR_REGEX.test(val.trim())) {
      safe[field] = val.trim().toUpperCase();
    }
  }

  return safe;
}

function parseThemeConfigJson(raw: string | ThemeConfigurationJson | null): ThemeConfigurationJson {
  if (!raw) return {};
  if (typeof raw === 'object') return sanitizeThemeConfiguration(raw);
  try {
    return sanitizeThemeConfiguration(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function sanitizeSvgBuffer(buffer: Buffer): Buffer {
  const text = buffer.toString('utf-8').trim();
  if (!/<svg[\s>]/i.test(text) || !/<\/svg>\s*$/i.test(text)) {
    throw ApiError.badRequest('Uploaded SVG file is malformed.');
  }

  // Reject dangerous active content inside SVG
  const forbiddenPatterns = [
    /<\s*script\b/i,
    /<\s*iframe\b/i,
    /<\s*object\b/i,
    /<\s*embed\b/i,
    /<\s*foreignObject\b/i,
    /\bon[a-z]+\s*=/i,
    /javascript\s*:/i,
    /vbscript\s*:/i,
    /data\s*:\s*text\/html/i,
    /xlink:href\s*=\s*["']\s*https?:/i,
    /\bhref\s*=\s*["']\s*https?:/i,
  ];

  for (const pattern of forbiddenPatterns) {
    if (pattern.test(text)) {
      throw ApiError.badRequest(
        'SVG contains disallowed scripts, event handlers, or external references. Please upload a clean SVG or PNG/JPG logo.'
      );
    }
  }

  return Buffer.from(text, 'utf-8');
}

function verifyRasterMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 12) return false;
  if (ext === 'png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (ext === 'jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === 'webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function buildFallbackDto(tenantId: number): TenantBrandingDto {
  return {
    id: null,
    tenantId,
    brandName: DEFAULT_BRANDING_VALUES.brandName,
    logoUrl: null,
    themeMode: DEFAULT_BRANDING_VALUES.themeMode,
    themePreset: DEFAULT_BRANDING_VALUES.themePreset,
    primaryColor: DEFAULT_BRANDING_VALUES.primaryColor,
    secondaryColor: DEFAULT_BRANDING_VALUES.secondaryColor,
    accentColor: DEFAULT_BRANDING_VALUES.accentColor,
    backgroundColor: DEFAULT_BRANDING_VALUES.backgroundColor,
    surfaceColor: DEFAULT_BRANDING_VALUES.surfaceColor,
    textColor: DEFAULT_BRANDING_VALUES.textColor,
    mutedColor: DEFAULT_BRANDING_VALUES.mutedColor,
    borderColor: DEFAULT_BRANDING_VALUES.borderColor,
    sidebarBackground: DEFAULT_BRANDING_VALUES.sidebarBackground,
    sidebarText: DEFAULT_BRANDING_VALUES.sidebarText,
    themeConfiguration: {},
    onboardingCompleted: false,
    needsOnboarding: false, // Backward compatibility: legacy accounts without a record continue normally
    hasCustomBranding: false,
    createdAt: null,
    updatedAt: null,
  };
}

function toDto(row: TenantBrandingRow): TenantBrandingDto {
  const completed = Boolean(row.onboarding_completed);
  const logoExists =
    Boolean(row.logo_url) &&
    (!row.logo_storage_path || isStoredObjectPresentSync(row.logo_storage_path));

  return {
    id: Number(row.id),
    tenantId: Number(row.tenant_id),
    brandName: row.brand_name,
    logoUrl: logoExists ? row.logo_url : null,
    themeMode: row.theme_mode === 'dark' ? 'dark' : 'light',
    themePreset: (['default', 'suggested', 'light', 'dark', 'custom'].includes(row.theme_preset)
      ? row.theme_preset
      : 'default') as ThemePreset,
    primaryColor: row.primary_color,
    secondaryColor: row.secondary_color,
    accentColor: row.accent_color,
    backgroundColor: row.background_color,
    surfaceColor: row.surface_color,
    textColor: row.text_color,
    mutedColor: row.muted_color,
    borderColor: row.border_color,
    sidebarBackground: row.sidebar_background,
    sidebarText: row.sidebar_text,
    themeConfiguration: parseThemeConfigJson(row.theme_configuration),
    onboardingCompleted: completed,
    needsOnboarding: !completed,
    hasCustomBranding: completed || Boolean(row.logo_url) || row.theme_preset !== 'default',
    createdAt: normalizeTimestamp(row.created_at),
    updatedAt: normalizeTimestamp(row.updated_at),
  };
}

export async function getTenantBranding(
  tenantId: number,
  conn?: DbClient
): Promise<TenantBrandingDto> {
  const row = await queryOne<TenantBrandingRow>(
    'SELECT * FROM tenant_branding WHERE tenant_id = ?',
    [tenantId],
    conn
  );
  if (!row) {
    return buildFallbackDto(tenantId);
  }
  return toDto(row);
}

export async function initializeTenantBrandingForNewOrg(
  tenantId: number,
  initialBrandName?: string,
  conn?: DbClient
): Promise<TenantBrandingDto> {
  const brandName =
    initialBrandName && initialBrandName.trim().length >= 2
      ? sanitizeBrandName(initialBrandName)
      : DEFAULT_BRANDING_VALUES.brandName;

  await execute(
    `INSERT INTO tenant_branding (
      tenant_id, brand_name, theme_mode, theme_preset,
      primary_color, secondary_color, accent_color,
      background_color, surface_color, text_color, muted_color,
      border_color, sidebar_background, sidebar_text,
      theme_configuration, onboarding_completed
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, FALSE)
    ON DUPLICATE KEY UPDATE updated_at = CURRENT_TIMESTAMP`,
    [
      tenantId,
      brandName,
      DEFAULT_BRANDING_VALUES.themeMode,
      DEFAULT_BRANDING_VALUES.themePreset,
      DEFAULT_BRANDING_VALUES.primaryColor,
      DEFAULT_BRANDING_VALUES.secondaryColor,
      DEFAULT_BRANDING_VALUES.accentColor,
      DEFAULT_BRANDING_VALUES.backgroundColor,
      DEFAULT_BRANDING_VALUES.surfaceColor,
      DEFAULT_BRANDING_VALUES.textColor,
      DEFAULT_BRANDING_VALUES.mutedColor,
      DEFAULT_BRANDING_VALUES.borderColor,
      DEFAULT_BRANDING_VALUES.sidebarBackground,
      DEFAULT_BRANDING_VALUES.sidebarText,
      JSON.stringify({}),
    ],
    conn
  );

  return getTenantBranding(tenantId, conn);
}

export async function upsertTenantBranding(
  tenantId: number,
  input: UpdateBrandingInput
): Promise<TenantBrandingDto> {
  const brandName = sanitizeBrandName(input.brandName);
  const themeMode: ThemeMode = input.themeMode === 'dark' ? 'dark' : 'light';
  const themePreset: ThemePreset =
    input.themePreset && ['default', 'suggested', 'light', 'dark', 'custom'].includes(input.themePreset)
      ? input.themePreset
      : 'custom';

  const primaryColor = validateHexColor(input.primaryColor, 'primaryColor');
  const secondaryColor = validateHexColor(input.secondaryColor, 'secondaryColor');
  const accentColor = validateHexColor(input.accentColor, 'accentColor');
  const backgroundColor = validateHexColor(input.backgroundColor, 'backgroundColor');
  const surfaceColor = validateHexColor(input.surfaceColor, 'surfaceColor');
  const textColor = validateHexColor(input.textColor, 'textColor');
  const mutedColor = validateHexColor(input.mutedColor, 'mutedColor');
  const borderColor = validateHexColor(input.borderColor, 'borderColor');
  const sidebarBackground = validateHexColor(input.sidebarBackground, 'sidebarBackground');
  const sidebarText = validateHexColor(input.sidebarText, 'sidebarText');
  const themeConfiguration = sanitizeThemeConfiguration(input.themeConfiguration);
  const onboardingCompleted = input.onboardingCompleted ?? true;

  await execute(
    `INSERT INTO tenant_branding (
      tenant_id, brand_name, theme_mode, theme_preset,
      primary_color, secondary_color, accent_color,
      background_color, surface_color, text_color, muted_color,
      border_color, sidebar_background, sidebar_text,
      theme_configuration, onboarding_completed
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      brand_name = VALUES(brand_name),
      theme_mode = VALUES(theme_mode),
      theme_preset = VALUES(theme_preset),
      primary_color = VALUES(primary_color),
      secondary_color = VALUES(secondary_color),
      accent_color = VALUES(accent_color),
      background_color = VALUES(background_color),
      surface_color = VALUES(surface_color),
      text_color = VALUES(text_color),
      muted_color = VALUES(muted_color),
      border_color = VALUES(border_color),
      sidebar_background = VALUES(sidebar_background),
      sidebar_text = VALUES(sidebar_text),
      theme_configuration = VALUES(theme_configuration),
      onboarding_completed = VALUES(onboarding_completed)`,
    [
      tenantId,
      brandName,
      themeMode,
      themePreset,
      primaryColor,
      secondaryColor,
      accentColor,
      backgroundColor,
      surfaceColor,
      textColor,
      mutedColor,
      borderColor,
      sidebarBackground,
      sidebarText,
      JSON.stringify(themeConfiguration),
      onboardingCompleted ? 1 : 0,
    ]
  );

  return getTenantBranding(tenantId);
}

export async function uploadTenantLogo(
  tenantId: number,
  file: Express.Multer.File | undefined
): Promise<TenantBrandingDto> {
  if (!file || file.size === 0) {
    throw ApiError.badRequest('Please select a logo image to upload.');
  }
  if (file.size > MAX_LOGO_FILE_SIZE) {
    throw ApiError.badRequest('Logo file is too large. Maximum allowed size is 2 MB.');
  }

  const contentType = (file.mimetype ?? '').toLowerCase();
  const ext = ALLOWED_LOGO_MIME_TYPES[contentType];
  if (!ext) {
    throw ApiError.badRequest('Only PNG, JPG, JPEG, WEBP, and clean SVG logos are supported.');
  }

  let finalBuffer = file.buffer;
  if (ext === 'svg') {
    finalBuffer = sanitizeSvgBuffer(file.buffer);
  } else if (!verifyRasterMagicBytes(file.buffer, ext)) {
    throw ApiError.badRequest('Uploaded file content does not match its declared image type.');
  }

  const existing = await queryOne<TenantBrandingRow>(
    'SELECT * FROM tenant_branding WHERE tenant_id = ?',
    [tenantId]
  );

  const randomSuffix = crypto.randomBytes(6).toString('hex');
  const storedName = `tenant-${tenantId}-${Date.now()}-${randomSuffix}.${ext}`;
  const objectKey = `tenants/${tenantId}/branding/${storedName}`;
  const targetRef = await putStoredObject({
    key: objectKey,
    localBaseDir: env.brandingUploadsDir,
    buffer: finalBuffer,
    contentType,
  });

  const logoUrl = `/api/branding/logo/${storedName}`;
  const originalName = (file.originalname || `logo.${ext}`).slice(0, 255);

  try {
    if (existing) {
      await execute(
        `UPDATE tenant_branding
         SET logo_url = ?, logo_storage_path = ?, logo_content_type = ?, logo_file_name = ?
         WHERE tenant_id = ?`,
        [logoUrl, targetRef, contentType, originalName, tenantId]
      );
    } else {
      await execute(
        `INSERT INTO tenant_branding (
          tenant_id, brand_name, logo_url, logo_storage_path, logo_content_type, logo_file_name,
          theme_mode, theme_preset, primary_color, secondary_color, accent_color,
          background_color, surface_color, text_color, muted_color,
          border_color, sidebar_background, sidebar_text, theme_configuration, onboarding_completed
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, FALSE)`,
        [
          tenantId,
          DEFAULT_BRANDING_VALUES.brandName,
          logoUrl,
          targetRef,
          contentType,
          originalName,
          DEFAULT_BRANDING_VALUES.themeMode,
          DEFAULT_BRANDING_VALUES.themePreset,
          DEFAULT_BRANDING_VALUES.primaryColor,
          DEFAULT_BRANDING_VALUES.secondaryColor,
          DEFAULT_BRANDING_VALUES.accentColor,
          DEFAULT_BRANDING_VALUES.backgroundColor,
          DEFAULT_BRANDING_VALUES.surfaceColor,
          DEFAULT_BRANDING_VALUES.textColor,
          DEFAULT_BRANDING_VALUES.mutedColor,
          DEFAULT_BRANDING_VALUES.borderColor,
          DEFAULT_BRANDING_VALUES.sidebarBackground,
          DEFAULT_BRANDING_VALUES.sidebarText,
          JSON.stringify({}),
        ]
      );
    }
  } catch (dbErr) {
    try {
      await deleteStoredObject(targetRef, { tenantId });
    } catch {
      logOrphanedStorageObject(targetRef, tenantId, 'logo_db_write_rollback_cleanup_failed');
    }
    throw dbErr;
  }

  if (existing?.logo_storage_path && existing.logo_storage_path !== targetRef) {
    try {
      await deleteStoredObject(existing.logo_storage_path, { tenantId });
    } catch {
      logOrphanedStorageObject(existing.logo_storage_path, tenantId, 'previous_logo_cleanup_failed');
    }
  }

  return getTenantBranding(tenantId);
}

export async function removeTenantLogo(tenantId: number): Promise<TenantBrandingDto> {
  const existing = await queryOne<TenantBrandingRow>(
    'SELECT logo_storage_path FROM tenant_branding WHERE tenant_id = ?',
    [tenantId]
  );

  if (existing) {
    if (existing.logo_storage_path) {
      // Delete stored object before clearing DB reference so storage errors are not silently masked as success
      await deleteStoredObject(existing.logo_storage_path, { tenantId });
    }
    await execute(
      `UPDATE tenant_branding
       SET logo_url = NULL, logo_storage_path = NULL, logo_content_type = NULL, logo_file_name = NULL
       WHERE tenant_id = ?`,
      [tenantId]
    );
  }

  return getTenantBranding(tenantId);
}

export async function resetTenantBranding(
  tenantId: number,
  resetOnboarding = false
): Promise<TenantBrandingDto> {
  const existing = await queryOne<TenantBrandingRow>(
    'SELECT logo_storage_path FROM tenant_branding WHERE tenant_id = ?',
    [tenantId]
  );

  if (existing) {
    if (existing.logo_storage_path) {
      await deleteStoredObject(existing.logo_storage_path, { tenantId });
    }
    await execute(
      `UPDATE tenant_branding
       SET brand_name = ?,
           logo_url = NULL,
           logo_storage_path = NULL,
           logo_content_type = NULL,
           logo_file_name = NULL,
           theme_mode = ?,
           theme_preset = ?,
           primary_color = ?,
           secondary_color = ?,
           accent_color = ?,
           background_color = ?,
           surface_color = ?,
           text_color = ?,
           muted_color = ?,
           border_color = ?,
           sidebar_background = ?,
           sidebar_text = ?,
           theme_configuration = ?,
           onboarding_completed = ?
       WHERE tenant_id = ?`,
      [
        DEFAULT_BRANDING_VALUES.brandName,
        DEFAULT_BRANDING_VALUES.themeMode,
        DEFAULT_BRANDING_VALUES.themePreset,
        DEFAULT_BRANDING_VALUES.primaryColor,
        DEFAULT_BRANDING_VALUES.secondaryColor,
        DEFAULT_BRANDING_VALUES.accentColor,
        DEFAULT_BRANDING_VALUES.backgroundColor,
        DEFAULT_BRANDING_VALUES.surfaceColor,
        DEFAULT_BRANDING_VALUES.textColor,
        DEFAULT_BRANDING_VALUES.mutedColor,
        DEFAULT_BRANDING_VALUES.borderColor,
        DEFAULT_BRANDING_VALUES.sidebarBackground,
        DEFAULT_BRANDING_VALUES.sidebarText,
        JSON.stringify({}),
        resetOnboarding ? 0 : 1,
        tenantId,
      ]
    );
  }

  return getTenantBranding(tenantId);
}

export async function loadTenantLogoFile(
  tenantId: number,
  requestedFileName: string
): Promise<{ bytes: Buffer; contentType: string; fileName: string }> {
  // Prevent path traversal and enforce strict tenant isolation
  const safeFile = path.basename(requestedFileName);
  if (!safeFile || safeFile !== requestedFileName || !safeFile.startsWith(`tenant-${tenantId}-`)) {
    throw ApiError.notFound('Logo not found');
  }

  const row = await queryOne<{
    logo_url: string | null;
    logo_storage_path: string | null;
    logo_content_type: string | null;
    logo_file_name: string | null;
  }>(
    'SELECT logo_url, logo_storage_path, logo_content_type, logo_file_name FROM tenant_branding WHERE tenant_id = ?',
    [tenantId]
  );

  if (!row || !row.logo_storage_path || row.logo_url !== `/api/branding/logo/${safeFile}`) {
    throw ApiError.notFound('Logo not found');
  }

  const bytes = await getStoredObject(row.logo_storage_path, { tenantId });
  if (!bytes) {
    throw ApiError.notFound('Stored logo file is missing');
  }

  return {
    bytes,
    contentType: row.logo_content_type || 'application/octet-stream',
    fileName: row.logo_file_name || safeFile,
  };
}
