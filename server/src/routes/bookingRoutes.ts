import { Router } from 'express';
import * as bookingController from '../controllers/bookingController.js';
import { blockDemoUser } from '../middleware/security.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const bookingRouter = Router();

bookingRouter.get('/', asyncHandler(bookingController.list));
bookingRouter.post(
  '/run-expiry-check',
  blockDemoUser('Running booking expiry checks'),
  asyncHandler(bookingController.runExpiryCheck)
);
bookingRouter.get('/:id', asyncHandler(bookingController.getById));
bookingRouter.post(
  '/',
  blockDemoUser('Creating bookings'),
  asyncHandler(bookingController.create)
);
bookingRouter.put(
  '/:id',
  blockDemoUser('Updating bookings'),
  asyncHandler(bookingController.update)
);
bookingRouter.post(
  '/:id/confirm',
  blockDemoUser('Confirming bookings'),
  asyncHandler(bookingController.confirm)
);
bookingRouter.post(
  '/:id/reschedule',
  blockDemoUser('Rescheduling bookings'),
  asyncHandler(bookingController.reschedule)
);
bookingRouter.post(
  '/:id/extend-hold',
  blockDemoUser('Extending booking holds'),
  asyncHandler(bookingController.extendHold)
);
bookingRouter.post(
  '/:id/change-bed',
  blockDemoUser('Changing booking beds'),
  asyncHandler(bookingController.changeBed)
);
bookingRouter.get('/:id/cancel/preview', asyncHandler(bookingController.previewCancel));
bookingRouter.post(
  '/:id/cancel',
  blockDemoUser('Cancelling bookings'),
  asyncHandler(bookingController.cancel)
);
bookingRouter.post(
  '/:id/no-show',
  blockDemoUser('Marking bookings as no-show'),
  asyncHandler(bookingController.noShow)
);
