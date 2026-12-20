import { Router } from 'express';
import * as stayController from '../controllers/stayController.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const stayRouter = Router();

stayRouter.get('/', asyncHandler(stayController.list));
stayRouter.post('/move-in', asyncHandler(stayController.moveIn));
stayRouter.post('/:stayId/notice', asyncHandler(stayController.giveNotice));
stayRouter.get('/:stayId/move-out/preview', asyncHandler(stayController.previewMoveOut));
stayRouter.post('/:stayId/move-out', asyncHandler(stayController.moveOut));
