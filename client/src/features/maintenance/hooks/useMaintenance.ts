import { useQuery, useQueryClient } from '@tanstack/react-query';
import { maintenanceService } from '../services/maintenanceService';

export function useMaintenanceTickets(statusFilter: string, priorityFilter: string) {
  return useQuery({
    queryKey: ['maintenance', statusFilter, priorityFilter],
    queryFn: () =>
      maintenanceService.list({ status: statusFilter, priority: priorityFilter }),
  });
}

export function useInvalidateMaintenance() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['maintenance'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
}
