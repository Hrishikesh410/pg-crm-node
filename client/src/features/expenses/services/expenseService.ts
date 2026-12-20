import { apiClient, API_ENDPOINTS } from '@/services/api';

export const expenseService = {
  async list(params?: { propertyId?: string; category?: string; month?: string }) {
    const { data } = await apiClient.get(API_ENDPOINTS.expenses.list, {
      params: {
        propertyId: params?.propertyId || undefined,
        category: params?.category || undefined,
        month: params?.month || undefined,
      },
    });
    return data;
  },

  async create(payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.expenses.list, payload);
    return data;
  },
};
