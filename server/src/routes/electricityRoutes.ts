import { Router } from 'express';
import * as electricityController from '../controllers/electricityController.js';
import { blockDemoUser } from '../middleware/security.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const electricityRouter = Router();

electricityRouter.get('/', asyncHandler(electricityController.list));
electricityRouter.post(
  '/',
  blockDemoUser('Recording electricity bills'),
  asyncHandler(electricityController.create)
);
