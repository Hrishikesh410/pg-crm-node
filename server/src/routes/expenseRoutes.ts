import { Router } from 'express';
import * as expenseController from '../controllers/expenseController.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const expenseRouter = Router();

expenseRouter.get('/', asyncHandler(expenseController.list));
expenseRouter.post('/', asyncHandler(expenseController.create));
expenseRouter.post('/:id/adjust', asyncHandler(expenseController.adjust));
