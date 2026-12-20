import { useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingService } from '../services/bookingService';

export function useBookingsList(statusFilter = '') {
  return useQuery({
    queryKey: ['bookings', statusFilter],
    queryFn: () => bookingService.list(statusFilter),
  });
}

export function useBookingPrefill(bookingId: string | null) {
  return useQuery({
    queryKey: ['booking-prefill', bookingId],
    enabled: Boolean(bookingId),
    queryFn: () => bookingService.getById(bookingId!),
  });
}

export function useBookingCancelPreview(
  bookingId: number | null,
  refundMode: 'FULL' | 'PARTIAL' | 'FORFEIT',
  partialRefundAmount: string
) {
  return useQuery({
    queryKey: ['cancel-preview', bookingId, refundMode, partialRefundAmount],
    enabled: bookingId !== null,
    queryFn: () =>
      bookingService.getCancelPreview(bookingId!, {
        refundMode,
        partialRefundAmount:
          refundMode === 'PARTIAL' ? Number(partialRefundAmount || 0) : undefined,
      }),
  });
}

export function useInvalidateBookings() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['bookings'] });
    qc.invalidateQueries({ queryKey: ['bed-map'] });
    qc.invalidateQueries({ queryKey: ['properties'] });
    qc.invalidateQueries({ queryKey: ['ops-home'] });
    qc.invalidateQueries({ queryKey: ['ops-empty-beds'] });
    qc.invalidateQueries({ queryKey: ['residents'] });
  };
}
