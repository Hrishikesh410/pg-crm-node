import { apiClient, API_ENDPOINTS } from '@/services/api';

export const depositService = {
  async getSummary() {
    const { data } = await apiClient.get(API_ENDPOINTS.deposits.summary);
    return data;
  },

  async recordTransaction(payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.deposits.transactions, payload);
    return data;
  },
};
