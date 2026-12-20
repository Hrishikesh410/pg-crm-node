import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import { requireAuth } from '../middleware/security.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const authRouter = Router();

authRouter.get('/health', authController.health);
authRouter.get('/auth/csrf', authController.csrf);
authRouter.post('/auth/login', asyncHandler(authController.login));
authRouter.post('/auth/change-password', requireAuth, asyncHandler(authController.changePassword));
authRouter.get('/auth/me', requireAuth, authController.me);
authRouter.post('/auth/logout', asyncHandler(authController.logout));
