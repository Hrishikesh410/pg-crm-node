import { Router } from 'express';
import * as maintenanceController from '../controllers/maintenanceController.js';
import { blockDemoUser } from '../middleware/security.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const maintenanceRouter = Router();

maintenanceRouter.get('/', asyncHandler(maintenanceController.list));
maintenanceRouter.post(
  '/',
  blockDemoUser('Creating maintenance tickets'),
  asyncHandler(maintenanceController.create)
);
maintenanceRouter.patch(
  '/:id/status',
  blockDemoUser('Updating maintenance tickets'),
  asyncHandler(maintenanceController.updateStatus)
);
