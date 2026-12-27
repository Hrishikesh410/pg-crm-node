import { Router } from 'express';
import * as propertyController from '../controllers/propertyController.js';
import { blockDemoUser } from '../middleware/security.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const propertyRouter = Router();

propertyRouter.get('/properties', asyncHandler(propertyController.listProperties));
propertyRouter.post(
  '/properties',
  blockDemoUser('Creating properties'),
  asyncHandler(propertyController.createProperty)
);
propertyRouter.post(
  '/properties/quick-setup',
  blockDemoUser('Setting up properties'),
  asyncHandler(propertyController.quickSetup)
);
propertyRouter.put(
  '/properties/:id',
  blockDemoUser('Updating properties'),
  asyncHandler(propertyController.updateProperty)
);
propertyRouter.post(
  '/properties/:propertyId/floors',
  blockDemoUser('Adding floors'),
  asyncHandler(propertyController.createFloor)
);
propertyRouter.post(
  '/floors/:floorId/duplicate',
  blockDemoUser('Duplicating floors'),
  asyncHandler(propertyController.duplicateFloor)
);
propertyRouter.post(
  '/floors/:floorId/rooms',
  blockDemoUser('Adding rooms'),
  asyncHandler(propertyController.createRoom)
);
propertyRouter.post(
  '/floors/:floorId/rooms/bulk',
  blockDemoUser('Adding rooms'),
  asyncHandler(propertyController.bulkAddRooms)
);
propertyRouter.patch(
  '/rooms/:roomId/capacity',
  blockDemoUser('Updating room capacity'),
  asyncHandler(propertyController.updateRoomCapacity)
);
propertyRouter.post(
  '/rooms/:roomId/duplicate',
  blockDemoUser('Duplicating rooms'),
  asyncHandler(propertyController.duplicateRoom)
);
propertyRouter.post(
  '/rooms/:roomId/beds',
  blockDemoUser('Adding beds'),
  asyncHandler(propertyController.createBed)
);
propertyRouter.patch(
  '/beds/:bedId/status',
  blockDemoUser('Updating bed status'),
  asyncHandler(propertyController.updateBedStatus)
);
propertyRouter.get('/bed-map', asyncHandler(propertyController.getBedMap));
// Read-only CSV preview does not mutate state; commit is blocked for demo users
propertyRouter.post('/properties/import-csv/preview', asyncHandler(propertyController.previewCsv));
propertyRouter.post(
  '/properties/import-csv/commit',
  blockDemoUser('Importing properties'),
  asyncHandler(propertyController.commitCsv)
);
