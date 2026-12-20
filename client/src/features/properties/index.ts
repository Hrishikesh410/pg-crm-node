export { PropertiesPage } from './pages/PropertiesPage';
export { EmptyBedsPage } from './pages/EmptyBedsPage';
export { propertyService } from './services/propertyService';
export {
  usePropertiesList,
  useBedMap,
  useEmptyBeds,
  useInvalidateProperties,
} from './hooks/useProperties';
export {
  flattenBedMap,
  extractRoomsFromBedMap,
  extractAvailableBeds,
} from './utils/propertyHelpers';
