import { Router } from 'express';
import * as residentController from '../controllers/residentController.js';
import { blockDemoUser } from '../middleware/security.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const residentRouter = Router();

residentRouter.get('/', asyncHandler(residentController.list));
residentRouter.get('/:id', asyncHandler(residentController.profile));
residentRouter.post(
  '/',
  blockDemoUser('Creating residents'),
  asyncHandler(residentController.create)
);
residentRouter.put(
  '/:id',
  blockDemoUser('Updating residents'),
  asyncHandler(residentController.update)
);
