import { apiClient, API_ENDPOINTS, buildApiUrl } from '@/services/api';

export const residentService = {
  async list(params?: { status?: string; kycPending?: boolean }) {
    const { data } = await apiClient.get(API_ENDPOINTS.residents.list, {
      params: {
        status: params?.status || undefined,
        kycPending: params?.kycPending ? true : undefined,
      },
    });
    return data;
  },

  async getProfile(id: number) {
    const { data } = await apiClient.get(API_ENDPOINTS.residents.byId(id));
    return data;
  },

  async create(payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.residents.list, payload);
    return data;
  },

  async update(id: number, payload: Record<string, unknown>) {
    const { data } = await apiClient.put(API_ENDPOINTS.residents.byId(id), payload);
    return data;
  },

  async uploadDocument(residentId: number, docType: 'ID_PROOF' | 'AGREEMENT', file: File) {
    const fd = new FormData();
    fd.append('docType', docType);
    fd.append('file', file);
    const { data } = await apiClient.post(API_ENDPOINTS.residents.documents(residentId), fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  getDocumentFileUrl(docId: number): string {
    return buildApiUrl(API_ENDPOINTS.residents.documentFile(docId));
  },

  async giveNotice(stayId: number, expectedMoveOutDate: string) {
    const { data } = await apiClient.post(API_ENDPOINTS.stays.notice(stayId), {
      expectedMoveOutDate,
    });
    return data;
  },

  async changeRoom(payload: {
    stayId: number;
    newBedId: number;
    changeDate: string;
    newMonthlyRent: number;
    notes?: string;
  }) {
    const { data } = await apiClient.post(API_ENDPOINTS.residents.changeRoom, payload);
    return data;
  },
};
