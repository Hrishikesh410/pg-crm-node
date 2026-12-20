import { useQuery, useQueryClient } from '@tanstack/react-query';
import { electricityService } from '../services/electricityService';

export function useElectricityBills(month: string) {
  return useQuery({
    queryKey: ['electricity', month],
    queryFn: () => electricityService.list(month),
  });
}

export function useInvalidateElectricity() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['electricity'] });
    qc.invalidateQueries({ queryKey: ['invoices'] });
  };
}
