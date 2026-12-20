import { Router } from 'express';
import * as reportController from '../controllers/reportController.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const reportRouter = Router();

reportRouter.get('/:type', asyncHandler(reportController.getReport));
reportRouter.get('/:type/csv', asyncHandler(reportController.exportCsv));
