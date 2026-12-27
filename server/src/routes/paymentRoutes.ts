import { Router } from 'express';
import * as paymentController from '../controllers/paymentController.js';
import { blockDemoUser } from '../middleware/security.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const paymentRouter = Router();

paymentRouter.get('/', asyncHandler(paymentController.list));
paymentRouter.post(
  '/',
  blockDemoUser('Recording payments'),
  asyncHandler(paymentController.record)
);
paymentRouter.post(
  '/:id/reverse',
  blockDemoUser('Reversing payments'),
  asyncHandler(paymentController.reverse)
);
