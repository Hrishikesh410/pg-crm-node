import { apiClient, API_ENDPOINTS } from '@/services/api';

export const bookingService = {
  async list(status?: string) {
    const { data } = await apiClient.get(API_ENDPOINTS.bookings.list, {
      params: { status: status || undefined },
    });
    return data;
  },

  async getById(id: number | string) {
    const { data } = await apiClient.get(API_ENDPOINTS.bookings.byId(id));
    return data;
  },

  async create(payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.bookings.list, payload);
    return data;
  },

  async update(id: number, payload: Record<string, unknown>) {
    const { data } = await apiClient.put(API_ENDPOINTS.bookings.byId(id), payload);
    return data;
  },

  async confirm(id: number) {
    const { data } = await apiClient.post(API_ENDPOINTS.bookings.confirm(id), {
      remarks: 'Confirmed by owner',
    });
    return data;
  },

  async getCancelPreview(
    id: number,
    params: { refundMode: string; partialRefundAmount?: number }
  ) {
    const { data } = await apiClient.get(API_ENDPOINTS.bookings.cancelPreview(id), { params });
    return data;
  },

  async cancel(id: number, payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.bookings.cancel(id), payload);
    return data;
  },

  async markNoShow(id: number) {
    const { data } = await apiClient.post(API_ENDPOINTS.bookings.noShow(id), {
      remarks: 'Resident did not arrive',
    });
    return data;
  },

  async runExpiryCheck() {
    const { data } = await apiClient.post(API_ENDPOINTS.bookings.runExpiryCheck);
    return data;
  },
};
