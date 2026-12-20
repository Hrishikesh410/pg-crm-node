import { useQuery, useQueryClient } from '@tanstack/react-query';
import { stayService } from '../services/stayService';

export function useStaysList(statusFilter = 'ACTIVE') {
  return useQuery({
    queryKey: ['stays', statusFilter],
    queryFn: () => stayService.list(statusFilter),
  });
}

export function useLeavingSoon() {
  return useQuery({
    queryKey: ['ops-leaving-soon'],
    queryFn: () => stayService.getLeavingSoon(),
  });
}

export function useMoveOutPreview(stayId: number | null) {
  return useQuery({
    queryKey: ['moveout-preview', stayId],
    enabled: stayId !== null,
    queryFn: () => stayService.getMoveOutPreview(stayId!),
  });
}

export function useInvalidateStays() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['stays'] });
    qc.invalidateQueries({ queryKey: ['bookings'] });
    qc.invalidateQueries({ queryKey: ['bed-map'] });
    qc.invalidateQueries({ queryKey: ['residents'] });
    qc.invalidateQueries({ queryKey: ['deposits-summary'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
}
