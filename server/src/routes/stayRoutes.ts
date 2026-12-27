import { Router } from 'express';
import * as stayController from '../controllers/stayController.js';
import { blockDemoUser } from '../middleware/security.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const stayRouter = Router();

stayRouter.get('/', asyncHandler(stayController.list));
stayRouter.post(
  '/move-in',
  blockDemoUser('Recording move-ins'),
  asyncHandler(stayController.moveIn)
);
stayRouter.post(
  '/:stayId/notice',
  blockDemoUser('Recording move-out notices'),
  asyncHandler(stayController.giveNotice)
);
stayRouter.get('/:stayId/move-out/preview', asyncHandler(stayController.previewMoveOut));
stayRouter.post(
  '/:stayId/move-out',
  blockDemoUser('Recording move-outs'),
  asyncHandler(stayController.moveOut)
);
