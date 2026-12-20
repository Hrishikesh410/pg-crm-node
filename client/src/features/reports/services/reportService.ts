import { apiClient, API_ENDPOINTS, buildApiUrl } from '@/services/api';

export const reportService = {
  async fetchReport(reportType: string, params?: { propertyId?: string; month?: string }) {
    const { data } = await apiClient.get(API_ENDPOINTS.reports.byType(reportType), {
      params: {
        propertyId: params?.propertyId || undefined,
        month: params?.month || undefined,
      },
    });
    return data;
  },

  buildCsvDownloadUrl(
    reportType: string,
    params?: { propertyId?: string; month?: string }
  ): string {
    const search = new URLSearchParams();
    if (params?.propertyId) search.set('propertyId', params.propertyId);
    if (params?.month) search.set('month', params.month);
    const qs = search.toString();
    const base = buildApiUrl(API_ENDPOINTS.reports.csv(reportType));
    return qs ? `${base}?${qs}` : base;
  },
};
