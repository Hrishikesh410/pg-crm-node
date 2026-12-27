import { Router } from 'express';
import * as expenseController from '../controllers/expenseController.js';
import { blockDemoUser } from '../middleware/security.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const expenseRouter = Router();

expenseRouter.get('/', asyncHandler(expenseController.list));
expenseRouter.post(
  '/',
  blockDemoUser('Recording expenses'),
  asyncHandler(expenseController.create)
);
expenseRouter.post(
  '/:id/adjust',
  blockDemoUser('Adjusting expenses'),
  asyncHandler(expenseController.adjust)
);
