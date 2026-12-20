import { Router } from 'express';
import * as maintenanceController from '../controllers/maintenanceController.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const maintenanceRouter = Router();

maintenanceRouter.get('/', asyncHandler(maintenanceController.list));
maintenanceRouter.post('/', asyncHandler(maintenanceController.create));
maintenanceRouter.patch('/:id/status', asyncHandler(maintenanceController.updateStatus));
