import { apiClient, API_ENDPOINTS } from '@/services/api';

export const stayService = {
  async list(status?: string) {
    const { data } = await apiClient.get(API_ENDPOINTS.stays.list, {
      params: { status: status || undefined },
    });
    return data;
  },

  async getLeavingSoon() {
    const { data } = await apiClient.get(API_ENDPOINTS.stays.leavingSoon);
    return data;
  },

  async moveIn(payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.stays.moveIn, payload);
    return data;
  },

  async recordNotice(stayId: number, expectedMoveOutDate: string | null) {
    const { data } = await apiClient.post(API_ENDPOINTS.stays.notice(stayId), {
      expectedMoveOutDate,
    });
    return data;
  },

  async getMoveOutPreview(stayId: number) {
    const { data } = await apiClient.get(API_ENDPOINTS.stays.moveOutPreview(stayId));
    return data;
  },

  async moveOut(stayId: number, payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.stays.moveOut(stayId), payload);
    return data;
  },
};
