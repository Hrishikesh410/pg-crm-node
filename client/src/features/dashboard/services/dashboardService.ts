import { apiClient, API_ENDPOINTS } from '@/services/api';

export const dashboardService = {
  async getHomeSummary() {
    const { data } = await apiClient.get(API_ENDPOINTS.dashboard.home);
    return data;
  },

  async searchOperations(query: string) {
    const { data } = await apiClient.get(API_ENDPOINTS.dashboard.search, {
      params: { q: query.trim() },
    });
    return data;
  },

  async getDashboardMetrics(params: { propertyId?: string; month: string }) {
    const { data } = await apiClient.get(API_ENDPOINTS.dashboard.metrics, {
      params: {
        propertyId: params.propertyId || undefined,
        month: params.month,
      },
    });
    return data;
  },
};
