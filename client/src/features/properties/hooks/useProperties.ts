import { useQuery, useQueryClient } from '@tanstack/react-query';
import { propertyService } from '../services/propertyService';

export function usePropertiesList() {
  return useQuery({
    queryKey: ['properties'],
    queryFn: () => propertyService.list(),
  });
}

export function useBedMap(propertyId = '', floorId = '') {
  return useQuery({
    queryKey:
      propertyId || floorId ? ['bed-map', propertyId, floorId] : ['bed-map'],
    queryFn: () => propertyService.getBedMap({ propertyId, floorId }),
  });
}

export function useEmptyBeds(enabled = true) {
  return useQuery({
    queryKey: ['ops-empty-beds'],
    enabled,
    queryFn: () => propertyService.getEmptyBeds(),
  });
}

export function useInvalidateProperties() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['properties'] });
    qc.invalidateQueries({ queryKey: ['bed-map'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
}
