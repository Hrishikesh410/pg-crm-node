import { Router } from 'express';
import * as propertyController from '../controllers/propertyController.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const propertyRouter = Router();

propertyRouter.get('/properties', asyncHandler(propertyController.listProperties));
propertyRouter.post('/properties', asyncHandler(propertyController.createProperty));
propertyRouter.post('/properties/quick-setup', asyncHandler(propertyController.quickSetup));
propertyRouter.put('/properties/:id', asyncHandler(propertyController.updateProperty));
propertyRouter.post('/properties/:propertyId/floors', asyncHandler(propertyController.createFloor));
propertyRouter.post('/floors/:floorId/duplicate', asyncHandler(propertyController.duplicateFloor));
propertyRouter.post('/floors/:floorId/rooms', asyncHandler(propertyController.createRoom));
propertyRouter.post('/floors/:floorId/rooms/bulk', asyncHandler(propertyController.bulkAddRooms));
propertyRouter.patch('/rooms/:roomId/capacity', asyncHandler(propertyController.updateRoomCapacity));
propertyRouter.post('/rooms/:roomId/duplicate', asyncHandler(propertyController.duplicateRoom));
propertyRouter.post('/rooms/:roomId/beds', asyncHandler(propertyController.createBed));
propertyRouter.patch('/beds/:bedId/status', asyncHandler(propertyController.updateBedStatus));
propertyRouter.get('/bed-map', asyncHandler(propertyController.getBedMap));
propertyRouter.post('/properties/import-csv/preview', asyncHandler(propertyController.previewCsv));
propertyRouter.post('/properties/import-csv/commit', asyncHandler(propertyController.commitCsv));
