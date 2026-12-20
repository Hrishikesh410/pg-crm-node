import { Router } from 'express';
import * as residentController from '../controllers/residentController.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const residentRouter = Router();

residentRouter.get('/', asyncHandler(residentController.list));
residentRouter.get('/:id', asyncHandler(residentController.profile));
residentRouter.post('/', asyncHandler(residentController.create));
residentRouter.put('/:id', asyncHandler(residentController.update));
