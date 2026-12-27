import { Router } from 'express';
import * as invoiceController from '../controllers/invoiceController.js';
import { blockDemoUser } from '../middleware/security.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const invoiceRouter = Router();

invoiceRouter.get('/', asyncHandler(invoiceController.list));
invoiceRouter.get('/preview', asyncHandler(invoiceController.preview));
invoiceRouter.post(
  '/generate',
  blockDemoUser('Generating invoices'),
  asyncHandler(invoiceController.generate)
);
invoiceRouter.post(
  '/:id/charges',
  blockDemoUser('Adding invoice charges'),
  asyncHandler(invoiceController.addCharge)
);
invoiceRouter.post(
  '/:id/issue',
  blockDemoUser('Issuing invoices'),
  asyncHandler(invoiceController.issue)
);
invoiceRouter.post(
  '/:id/void',
  blockDemoUser('Voiding invoices'),
  asyncHandler(invoiceController.voidInvoice)
);
