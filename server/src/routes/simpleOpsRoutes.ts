import { Router } from 'express';
import multer from 'multer';
import * as simpleOpsController from '../controllers/simpleOpsController.js';
import { blockDemoUser } from '../middleware/security.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const simpleOpsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 }, // 6 MB transport cap; service enforces 5 MB rule with friendly message
});

simpleOpsRouter.get('/ops/home', asyncHandler(simpleOpsController.homeSummary));
simpleOpsRouter.get('/ops/unpaid', asyncHandler(simpleOpsController.unpaid));
simpleOpsRouter.get('/ops/empty-beds', asyncHandler(simpleOpsController.emptyBeds));
simpleOpsRouter.get('/ops/leaving-soon', asyncHandler(simpleOpsController.leavingSoon));
simpleOpsRouter.get('/ops/search', asyncHandler(simpleOpsController.search));
simpleOpsRouter.post('/ops/change-room', asyncHandler(simpleOpsController.changeRoom));

simpleOpsRouter.get('/residents/:residentId/documents', asyncHandler(simpleOpsController.listDocuments));
simpleOpsRouter.post(
  '/residents/:residentId/documents',
  blockDemoUser('Uploading resident documents'),
  upload.single('file'),
  asyncHandler(simpleOpsController.uploadDocument)
);
simpleOpsRouter.get('/documents/:docId/file', asyncHandler(simpleOpsController.downloadDocument));
