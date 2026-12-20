import { apiClient, API_ENDPOINTS } from '@/services/api';

export const electricityService = {
  async list(month?: string) {
    const { data } = await apiClient.get(API_ENDPOINTS.electricity.list, {
      params: { month: month || undefined },
    });
    return data;
  },

  async create(payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.electricity.list, payload);
    return data;
  },
};
