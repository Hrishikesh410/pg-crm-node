import { Router } from 'express';
import multer from 'multer';
import * as brandingController from '../controllers/brandingController.js';
import { blockDemoUser, requireBrandingAdmin } from '../middleware/security.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const brandingRouter = Router();

const logoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 }, // 3 MB transport cap; service enforces 2 MB limit with friendly message
});

brandingRouter.get('/', asyncHandler(brandingController.getBranding));
brandingRouter.put('/', requireBrandingAdmin, asyncHandler(brandingController.updateBranding));
brandingRouter.post(
  '/logo',
  requireBrandingAdmin,
  blockDemoUser('Uploading brand logos'),
  logoUpload.single('logo'),
  asyncHandler(brandingController.uploadLogo)
);
brandingRouter.delete('/logo', requireBrandingAdmin, asyncHandler(brandingController.deleteLogo));
brandingRouter.post('/reset', requireBrandingAdmin, asyncHandler(brandingController.resetBranding));
brandingRouter.get('/logo/:fileName', asyncHandler(brandingController.getLogoFile));
