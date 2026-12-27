import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import { blockDemoUser, requireAuth, requireBrandingAdmin } from '../middleware/security.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const authRouter = Router();

authRouter.get('/health', authController.health);
authRouter.get('/health/db', asyncHandler(authController.healthDb));
authRouter.get('/auth/csrf', authController.csrf);
authRouter.get('/auth/config', authController.authConfig);
authRouter.post('/auth/login', asyncHandler(authController.login));
authRouter.post('/auth/register', asyncHandler(authController.register));
authRouter.post(
  '/auth/change-password',
  requireAuth,
  blockDemoUser('Changing password'),
  asyncHandler(authController.changePassword)
);
authRouter.get('/auth/me', requireAuth, asyncHandler(authController.me));
authRouter.post('/auth/logout', asyncHandler(authController.logout));
authRouter.get('/auth/team', requireAuth, requireBrandingAdmin, asyncHandler(authController.listTeamMembers));
authRouter.post(
  '/auth/team',
  requireAuth,
  requireBrandingAdmin,
  blockDemoUser('Adding team members'),
  asyncHandler(authController.createTeamMember)
);
