import { useQuery } from '@tanstack/react-query';
import { reportService } from '../services/reportService';

export function useReportData(reportType: string, propertyId: string, month: string) {
  return useQuery({
    queryKey: ['report', reportType, propertyId, month],
    enabled: reportType !== 'charts',
    queryFn: () => reportService.fetchReport(reportType, { propertyId, month }),
  });
}
