import { useQuery, useQueryClient } from '@tanstack/react-query';
import { expenseService } from '../services/expenseService';

export function useExpensesList(propertyId: string, category: string, month: string) {
  return useQuery({
    queryKey: ['expenses', propertyId, category, month],
    queryFn: () => expenseService.list({ propertyId, category, month }),
  });
}

export function useInvalidateExpenses() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['expenses'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
}
