import { apiClient, API_ENDPOINTS } from '@/services/api';

export const maintenanceService = {
  async list(params?: { status?: string; priority?: string }) {
    const { data } = await apiClient.get(API_ENDPOINTS.maintenance.list, {
      params: {
        status: params?.status || undefined,
        priority: params?.priority || undefined,
      },
    });
    return data;
  },

  async create(payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.maintenance.list, payload);
    return data;
  },

  async updateStatus(id: number, status: string) {
    const { data } = await apiClient.patch(API_ENDPOINTS.maintenance.status(id), {
      status,
      remarks: `Moved to ${status}`,
    });
    return data;
  },
};
