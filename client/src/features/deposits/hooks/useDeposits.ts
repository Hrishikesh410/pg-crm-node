import { useQuery, useQueryClient } from '@tanstack/react-query';
import { depositService } from '../services/depositService';

export function useDepositsSummary() {
  return useQuery({
    queryKey: ['deposits-summary'],
    queryFn: () => depositService.getSummary(),
  });
}

export function useInvalidateDeposits() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['deposits-summary'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
}
