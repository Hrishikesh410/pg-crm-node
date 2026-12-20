import { apiClient, API_ENDPOINTS } from '@/services/api';

export const paymentService = {
  async listInvoices(params?: { propertyId?: string; month?: string; status?: string }) {
    const { data } = await apiClient.get(API_ENDPOINTS.payments.invoices, {
      params: {
        propertyId: params?.propertyId || undefined,
        month: params?.month || undefined,
        status: params?.status || undefined,
      },
    });
    return data;
  },

  async previewInvoices(params: { billingMonth: string; propertyId?: string }) {
    const { data } = await apiClient.get(API_ENDPOINTS.payments.invoicesPreview, {
      params: {
        billingMonth: params.billingMonth,
        propertyId: params.propertyId || undefined,
      },
    });
    return data;
  },

  async generateInvoices(payload: {
    billingMonth: string;
    propertyId: number | null;
    draft: boolean;
  }) {
    const { data } = await apiClient.post(API_ENDPOINTS.payments.invoicesGenerate, payload);
    return data;
  },

  async voidInvoice(invoiceId: number, reason: string) {
    const { data } = await apiClient.post(API_ENDPOINTS.payments.voidInvoice(invoiceId), {
      reason,
    });
    return data;
  },

  async listPayments() {
    const { data } = await apiClient.get(API_ENDPOINTS.payments.list);
    return data;
  },

  async recordPayment(payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.payments.list, payload);
    return data;
  },

  async reversePayment(paymentId: number, reason: string) {
    const { data } = await apiClient.post(API_ENDPOINTS.payments.reversePayment(paymentId), {
      reason,
    });
    return data;
  },

  async listUnpaid(bucket: string) {
    const { data } = await apiClient.get(API_ENDPOINTS.payments.unpaid, {
      params: { bucket },
    });
    return data;
  },
};
