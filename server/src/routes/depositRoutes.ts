import { Router } from 'express';
import * as depositController from '../controllers/depositController.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const depositRouter = Router();

depositRouter.get('/summary', asyncHandler(depositController.summary));
depositRouter.get('/transactions', asyncHandler(depositController.transactions));
depositRouter.post('/transactions', asyncHandler(depositController.record));
