import { useQuery } from '@tanstack/react-query';
import { dashboardService } from '../services/dashboardService';

export function useHomeSummary() {
  return useQuery({
    queryKey: ['ops-home'],
    queryFn: () => dashboardService.getHomeSummary(),
  });
}

export function useOperationsSearch(queryKeyPrefix: string, query: string) {
  return useQuery({
    queryKey: [queryKeyPrefix, query],
    enabled: query.trim().length >= 2,
    queryFn: () => dashboardService.searchOperations(query),
  });
}

export function useDashboardMetrics(propertyId: string, month: string) {
  return useQuery({
    queryKey: ['dashboard', propertyId, month],
    queryFn: () => dashboardService.getDashboardMetrics({ propertyId, month }),
  });
}
