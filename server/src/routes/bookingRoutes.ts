import { Router } from 'express';
import * as bookingController from '../controllers/bookingController.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const bookingRouter = Router();

bookingRouter.get('/', asyncHandler(bookingController.list));
bookingRouter.post('/run-expiry-check', asyncHandler(bookingController.runExpiryCheck));
bookingRouter.get('/:id', asyncHandler(bookingController.getById));
bookingRouter.post('/', asyncHandler(bookingController.create));
bookingRouter.put('/:id', asyncHandler(bookingController.update));
bookingRouter.post('/:id/confirm', asyncHandler(bookingController.confirm));
bookingRouter.post('/:id/reschedule', asyncHandler(bookingController.reschedule));
bookingRouter.post('/:id/extend-hold', asyncHandler(bookingController.extendHold));
bookingRouter.post('/:id/change-bed', asyncHandler(bookingController.changeBed));
bookingRouter.get('/:id/cancel/preview', asyncHandler(bookingController.previewCancel));
bookingRouter.post('/:id/cancel', asyncHandler(bookingController.cancel));
bookingRouter.post('/:id/no-show', asyncHandler(bookingController.noShow));
