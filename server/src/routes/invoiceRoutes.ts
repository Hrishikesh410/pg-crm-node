import { Router } from 'express';
import * as invoiceController from '../controllers/invoiceController.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const invoiceRouter = Router();

invoiceRouter.get('/', asyncHandler(invoiceController.list));
invoiceRouter.get('/preview', asyncHandler(invoiceController.preview));
invoiceRouter.post('/generate', asyncHandler(invoiceController.generate));
invoiceRouter.post('/:id/charges', asyncHandler(invoiceController.addCharge));
invoiceRouter.post('/:id/issue', asyncHandler(invoiceController.issue));
invoiceRouter.post('/:id/void', asyncHandler(invoiceController.voidInvoice));
