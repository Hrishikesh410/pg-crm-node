import { useQuery, useQueryClient } from '@tanstack/react-query';
import { paymentService } from '../services/paymentService';

export function useInvoicesList(propertyId: string, month: string, statusFilter: string) {
  return useQuery({
    queryKey: ['invoices', propertyId, month, statusFilter],
    queryFn: () =>
      paymentService.listInvoices({ propertyId, month, status: statusFilter }),
  });
}

export function usePaymentsList() {
  return useQuery({
    queryKey: ['payments'],
    queryFn: () => paymentService.listPayments(),
  });
}

export function useInvoicePreview(billingMonth: string, propertyId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['invoice-preview', billingMonth, propertyId],
    enabled: enabled && Boolean(billingMonth),
    queryFn: () => paymentService.previewInvoices({ billingMonth, propertyId }),
  });
}

export function useUnpaidList(bucket: string) {
  return useQuery({
    queryKey: ['ops-unpaid', bucket],
    queryFn: () => paymentService.listUnpaid(bucket),
  });
}

export function useInvalidatePayments() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['ops-unpaid'] });
    qc.invalidateQueries({ queryKey: ['ops-home'] });
    qc.invalidateQueries({ queryKey: ['invoices'] });
    qc.invalidateQueries({ queryKey: ['payments'] });
    qc.invalidateQueries({ queryKey: ['residents'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
}
