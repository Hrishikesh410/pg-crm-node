import type { Request, Response } from 'express';
import { z } from 'zod';
import { getTenantId } from '../middleware/security.js';
import * as brandingService from '../services/brandingService.js';
import { validateBody } from '../utils/validate.js';

const hexSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a valid 6-digit hex color');

const updateBrandingSchema = z.object({
  brandName: z.string().trim().min(2, 'Brand name must be at least 2 characters').max(80, 'Brand name cannot exceed 80 characters'),
  themeMode: z.enum(['light', 'dark']),
  themePreset: z.enum(['default', 'suggested', 'light', 'dark', 'custom']).optional(),
  primaryColor: hexSchema,
  secondaryColor: hexSchema,
  accentColor: hexSchema,
  backgroundColor: hexSchema,
  surfaceColor: hexSchema,
  textColor: hexSchema,
  mutedColor: hexSchema,
  borderColor: hexSchema,
  sidebarBackground: hexSchema,
  sidebarText: hexSchema,
  themeConfiguration: z
    .object({
      extractedColors: z.array(hexSchema).max(8).optional(),
      primaryHoverColor: hexSchema.optional(),
      sidebarHoverColor: hexSchema.optional(),
      sidebarTitleColor: hexSchema.optional(),
      sidebarBorderColor: hexSchema.optional(),
      sidebarMutedColor: hexSchema.optional(),
      surfaceMutedColor: hexSchema.optional(),
    })
    .optional(),
  onboardingCompleted: z.boolean().optional(),
});

const resetBrandingSchema = z.object({
  resetOnboarding: z.boolean().optional(),
});

export async function getBranding(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const branding = await brandingService.getTenantBranding(tenantId);
  res.json(branding);
}

export async function updateBranding(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const body = validateBody(updateBrandingSchema, req.body);
  const updated = await brandingService.upsertTenantBranding(tenantId, body);
  res.json(updated);
}

export async function uploadLogo(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const updated = await brandingService.uploadTenantLogo(tenantId, req.file);
  res.json(updated);
}

export async function deleteLogo(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const updated = await brandingService.removeTenantLogo(tenantId);
  res.json(updated);
}

export async function resetBranding(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const body = validateBody(resetBrandingSchema, req.body ?? {});
  const updated = await brandingService.resetTenantBranding(tenantId, body.resetOnboarding ?? false);
  res.json(updated);
}

export async function getLogoFile(req: Request, res: Response) {
  const tenantId = getTenantId(req);
  const fileName = String(req.params.fileName || '');
  const loaded = await brandingService.loadTenantLogoFile(tenantId, fileName);

  res.setHeader('Content-Type', loaded.contentType);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (loaded.contentType === 'image/svg+xml') {
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  }
  res.send(loaded.bytes);
}
