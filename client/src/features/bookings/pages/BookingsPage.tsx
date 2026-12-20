import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  CheckCircle2,
  XCircle,
  ArrowRightLeft,
  UserCheck,
  Eye,
  RefreshCw,
  Pencil,
} from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { formatDisplayDate, formatINR, formatRelativeHint } from '@/utils';
import { BOOKING_STATUSES } from '@/constants';
import { Badge, Banner, Button, Card, LoadingState, Select } from '@/components/ui';
import {
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  type Column,
} from '@/components/shared';
import { useAppConfig } from '@/contexts';
import { extractAvailableBeds, useBedMap } from '@/features/properties';
import { bookingService } from '../services/bookingService';
import {
  useBookingCancelPreview,
  useBookingsList,
  useInvalidateBookings,
} from '../hooks/useBookings';
import { BookingFormModal, type BookingFormState } from '../components/BookingFormModal';
import { BookingDetailModal } from '../components/BookingDetailModal';
import {
  CancelBookingModal,
  type CancelBookingFormState,
} from '../components/CancelBookingModal';

const emptyForm: BookingFormState = {
  fullName: '',
  mobile: '',
  bedId: '',
  expectedMoveInDate: '',
  holdUntilDate: '',
  tokenAmount: '',
  tokenMethod: 'UPI',
};

export function BookingsPage() {
  const { config } = useAppConfig();
  const invalidate = useInvalidateBookings();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState('');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<any>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<BookingFormState>(emptyForm);

  const [detailBooking, setDetailBooking] = useState<any>(null);
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [noShowTarget, setNoShowTarget] = useState<any>(null);
  const [cancelForm, setCancelForm] = useState<CancelBookingFormState>({
    refundMode: 'FULL',
    partialRefundAmount: '0',
    refundMethod: 'UPI',
    referenceNumber: '',
    reason: '',
  });

  useEffect(() => {
    const isNew = searchParams.get('new');
    const preBedId = searchParams.get('bedId');
    if (isNew === '1' || preBedId) {
      setEditingBooking(null);
      setFormError(null);
      setForm({ ...emptyForm, bedId: preBedId || '' });
      setFormModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const { data: bookings = [], isLoading, error, refetch } = useBookingsList(statusFilter);
  const { data: bedMap = [] } = useBedMap();
  const { data: cancelPreview } = useBookingCancelPreview(
    cancelTarget?.id ?? null,
    cancelForm.refundMode,
    cancelForm.partialRefundAmount
  );

  const availableBeds = extractAvailableBeds(bedMap);

  const openCreate = () => {
    setEditingBooking(null);
    setFormError(null);
    setForm(emptyForm);
    setFormModalOpen(true);
  };

  const openEdit = (b: any) => {
    setEditingBooking(b);
    setFormError(null);
    setForm({
      fullName: b.residentName || '',
      mobile: b.residentMobile || '',
      bedId: b.bedId ? String(b.bedId) : '',
      expectedMoveInDate: b.expectedMoveInDate || '',
      holdUntilDate: b.holdUntilDate || '',
      tokenAmount: b.tokenAmount != null ? String(b.tokenAmount) : '',
      tokenMethod: b.tokenMethod || 'UPI',
    });
    setFormModalOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: async () => {
      const selectedBed = form.bedId
        ? availableBeds.find((b) => String(b.id) === form.bedId)
        : null;
      const rent = selectedBed ? Number(selectedBed.baseRent) : (editingBooking?.monthlyRent ?? undefined);
      if (editingBooking) {
        return bookingService.update(editingBooking.id, {
          fullName: form.fullName.trim(),
          mobile: form.mobile.trim(),
          bedId: form.bedId ? Number(form.bedId) : null,
          expectedMoveInDate: form.expectedMoveInDate || null,
          holdUntilDate: form.holdUntilDate || form.expectedMoveInDate || null,
          monthlyRent: rent ?? null,
          expectedDeposit: rent ? rent * 2 : (editingBooking.expectedDeposit ?? 0),
        });
      }
      return bookingService.create({
        fullName: form.fullName.trim(),
        mobile: form.mobile.trim(),
        bedId: form.bedId ? Number(form.bedId) : null,
        expectedMoveInDate: form.expectedMoveInDate || null,
        holdUntilDate: form.holdUntilDate || form.expectedMoveInDate || null,
        monthlyRent: rent,
        expectedDeposit: rent ? rent * 2 : 0,
        tokenAmount: Number(form.tokenAmount || 0),
        tokenMethod: form.tokenMethod,
        source: 'Direct',
        enquiryOnly: !form.bedId,
      });
    },
    onSuccess: (data) => {
      invalidate();
      setFormModalOpen(false);
      setEditingBooking(null);
      setFormError(null);
      setForm(emptyForm);
      setBanner({
        type: 'success',
        msg: editingBooking
          ? `Booking ${data.bookingNumber} updated.`
          : `Booking ${data.bookingNumber} saved for ${data.residentName}.`,
      });
    },
    onError: (e) => setFormError(getErrorMessage(e)),
  });

  const confirmMut = useMutation({
    mutationFn: (id: number) => bookingService.confirm(id),
    onSuccess: () => {
      invalidate();
      setBanner({ type: 'success', msg: 'Booking confirmed.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const cancelMut = useMutation({
    mutationFn: () =>
      bookingService.cancel(cancelTarget.id, {
        ...cancelForm,
        partialRefundAmount:
          cancelForm.refundMode === 'PARTIAL'
            ? Number(cancelForm.partialRefundAmount || 0)
            : undefined,
      }),
    onSuccess: () => {
      invalidate();
      setCancelConfirm(false);
      setCancelTarget(null);
      setBanner({ type: 'success', msg: 'Booking cancelled and bed is empty again.' });
    },
    onError: (e) => {
      setCancelConfirm(false);
      setBanner({ type: 'error', msg: getErrorMessage(e) });
    },
  });

  const noShowMut = useMutation({
    mutationFn: () => bookingService.markNoShow(noShowTarget.id),
    onSuccess: () => {
      invalidate();
      setNoShowTarget(null);
      setBanner({ type: 'success', msg: 'Marked No-Show and bed released.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const runExpiryMut = useMutation({
    mutationFn: () => bookingService.runExpiryCheck(),
    onSuccess: (data) => {
      invalidate();
      setBanner({
        type: 'success',
        msg: `Checked holds: ${data.expiredCount} expired, ${data.overdueFlaggedCount} overdue.`,
      });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const columns: Column<any>[] = [
    {
      key: 'no',
      header: 'Booking #',
      sortable: true,
      sortValue: (b) => b.bookingNumber,
      csvValue: (b) => b.bookingNumber,
      render: (b) => (
        <span className="font-mono text-xs font-bold text-brand-700 dark:text-brand-400">
          {b.bookingNumber}
        </span>
      ),
    },
    {
      key: 'resident',
      header: 'Person',
      sortable: true,
      sortValue: (b) => b.residentName,
      csvValue: (b) => b.residentName,
      render: (b) => (
        <div>
          <div className="font-semibold">{b.residentName}</div>
          <div className="text-xs text-slate-500">{b.residentMobile}</div>
        </div>
      ),
    },
    {
      key: 'bed',
      header: 'Bed',
      sortable: true,
      sortValue: (b) => b.bedLabel || '',
      csvValue: (b) => (b.bedLabel ? `${b.propertyName} / ${b.bedLabel}` : 'Not assigned'),
      render: (b) =>
        b.bedLabel ? (
          <div className="text-xs">
            <div className="font-medium">
              Room {b.roomNumber} / {b.bedLabel}
            </div>
            <div className="text-slate-500">{b.propertyName}</div>
          </div>
        ) : (
          <span className="text-xs text-slate-400">Not assigned yet</span>
        ),
    },
    {
      key: 'moveIn',
      header: 'Move-In Date',
      sortable: true,
      sortValue: (b) => b.expectedMoveInDate || '',
      csvValue: (b) => b.expectedMoveInDate || '',
      render: (b) =>
        b.expectedMoveInDate ? (
          <div className="text-xs">
            <div className="font-medium">
              {formatDisplayDate(b.expectedMoveInDate)}{' '}
              <span className="text-slate-400">({formatRelativeHint(b.expectedMoveInDate)})</span>
            </div>
            {b.overdueArrival && (
              <span className="mt-0.5 inline-block rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                Overdue
              </span>
            )}
          </div>
        ) : (
          <span className="text-xs text-slate-400">Not decided yet</span>
        ),
    },
    {
      key: 'token',
      header: 'Token Held',
      align: 'right',
      sortable: true,
      sortValue: (b) => Number(b.tokenHeld),
      csvValue: (b) => b.tokenHeld,
      render: (b) => (
        <span className="font-bold text-brand-700 dark:text-brand-400">
          {formatINR(b.tokenHeld)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (b) => b.status,
      csvValue: (b) => b.status,
      render: (b) => <Badge status={b.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (b) => {
        const isActive = b.status === 'BOOKED' || b.status === 'CONFIRMED';
        const isEditable = b.status !== 'MOVED_IN' && b.status !== 'CANCELLED';
        return (
          <div className="inline-flex flex-wrap justify-end gap-1">
            <Button
              size="xs"
              variant="secondary"
              onClick={() => setDetailBooking(b)}
              title="Ledger & History"
              aria-label={`View details for ${b.bookingNumber}`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            {isEditable && (
              <Button
                size="xs"
                variant="secondary"
                onClick={() => openEdit(b)}
                title="Edit Booking (Bed, Move-In Date, Hold)"
                aria-label={`Edit booking ${b.bookingNumber}`}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            )}
            {b.status === 'ENQUIRY' && (
              <Button
                size="xs"
                onClick={() => openEdit(b)}
                title="Assign Bed"
                leftIcon={<ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Assign Bed
              </Button>
            )}
            {(b.status === 'BOOKED' || (b.status === 'ENQUIRY' && b.bedId)) && (
              <Button
                size="xs"
                variant="secondary"
                onClick={() => confirmMut.mutate(b.id)}
                className="text-emerald-600"
                title="Confirm"
                aria-label={`Confirm booking ${b.bookingNumber}`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            )}
            {isActive && (
              <>
                <Button
                  size="xs"
                  onClick={() => navigate(`/stays?bookingId=${b.id}`)}
                  leftIcon={<UserCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Move In
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => setNoShowTarget(b)}
                  className="text-amber-600"
                  title="No-Show"
                >
                  NS
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    setCancelTarget(b);
                    setCancelForm({
                      refundMode: 'FULL',
                      partialRefundAmount: String(b.tokenHeld),
                      refundMethod: 'UPI',
                      referenceNumber: '',
                      reason: '',
                    });
                  }}
                  className="text-rose-600"
                  title="Cancel"
                  aria-label={`Cancel booking ${b.bookingNumber}`}
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bookings"
        subtitle="Simple bed reservations & advance tokens"
        helpText="Reserve an empty bed with just name and mobile. Use Edit to change bed, reschedule move-in date, or extend hold. Tap Move In when the person arrives."
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => runExpiryMut.mutate()}
              loading={runExpiryMut.isPending}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Check Expired Holds
            </Button>
            <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}>
              New Booking
            </Button>
          </>
        }
      />

      {banner && <Banner type={banner.type} message={banner.msg} onClose={() => setBanner(null)} />}
      {isLoading && <LoadingState message="Loading bookings..." />}
      {error && <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />}
      {!isLoading && bookings.length === 0 && (
        <EmptyState
          title="No bookings yet"
          description="Tap New Booking to reserve an empty bed in 30 seconds."
          action={<Button onClick={openCreate}>New Booking</Button>}
        />
      )}

      {!isLoading && bookings.length > 0 && (
        <DataTable
          data={bookings}
          columns={columns}
          rowKey={(b) => b.id}
          searchPlaceholder="Search booking #, name, mobile, bed..."
          searchFilter={(b, q) =>
            `${b.bookingNumber} ${b.residentName} ${b.residentMobile} ${b.bedLabel || ''} ${b.propertyName || ''}`
              .toLowerCase()
              .includes(q)
          }
          csvFilename={`${config.exportPrefix}-bookings.csv`}
          extraToolbar={
            <Select
              aria-label="Filter bookings by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              placeholderOption="All Statuses"
              options={BOOKING_STATUSES.map((s) => ({ value: s, label: s.replace('_', ' ') }))}
              containerClassName="w-full sm:w-auto"
            />
          }
          renderMobileCard={(b) => (
            <Card padding="sm" className="space-y-2">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-mono text-xs font-bold text-brand-600">
                    {b.bookingNumber}
                  </div>
                  <div className="font-semibold">
                    {b.residentName} ({b.residentMobile})
                  </div>
                  <div className="text-xs text-slate-500">
                    {b.bedLabel ? `${b.propertyName} • Bed ${b.bedLabel}` : 'No bed assigned yet'}
                  </div>
                </div>
                <Badge status={b.status} />
              </div>
              <div className="flex justify-between text-xs">
                <span>
                  {b.expectedMoveInDate
                    ? `Arrives ${formatDisplayDate(b.expectedMoveInDate)}`
                    : 'Move-in not decided'}
                </span>
                <span className="font-bold">Token: {formatINR(b.tokenHeld)}</span>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <Button size="xs" variant="secondary" onClick={() => setDetailBooking(b)}>
                  Details
                </Button>
                {b.status !== 'MOVED_IN' && b.status !== 'CANCELLED' && (
                  <Button size="xs" variant="secondary" onClick={() => openEdit(b)}>
                    Edit
                  </Button>
                )}
                {(b.status === 'BOOKED' || b.status === 'CONFIRMED') && (
                  <Button size="xs" onClick={() => navigate(`/stays?bookingId=${b.id}`)}>
                    Move In
                  </Button>
                )}
              </div>
            </Card>
          )}
        />
      )}

      <BookingFormModal
        open={formModalOpen}
        editingBooking={editingBooking}
        form={form}
        formError={formError}
        availableBeds={availableBeds}
        isPending={saveMut.isPending}
        onChange={setForm}
        onSubmit={() => {
          setFormError(null);
          saveMut.mutate();
        }}
        onClose={() => {
          setFormModalOpen(false);
          setEditingBooking(null);
        }}
      />

      <BookingDetailModal booking={detailBooking} onClose={() => setDetailBooking(null)} />

      <CancelBookingModal
        target={cancelTarget}
        form={cancelForm}
        preview={cancelPreview}
        onChange={setCancelForm}
        onProceed={() => setCancelConfirm(true)}
        onClose={() => setCancelTarget(null)}
      />

      <ConfirmDialog
        open={cancelConfirm}
        title="Confirm Booking Cancellation"
        message={`Cancel ${cancelTarget?.bookingNumber} for ${cancelTarget?.residentName} and release Bed ${cancelTarget?.bedLabel || '—'}?`}
        confirmLabel="Yes, Cancel Booking"
        loading={cancelMut.isPending}
        onConfirm={() => cancelMut.mutate()}
        onCancel={() => setCancelConfirm(false)}
      />

      <ConfirmDialog
        open={noShowTarget !== null}
        title="Mark as No-Show"
        message={`Mark ${noShowTarget?.residentName} as No-Show and make Bed ${noShowTarget?.bedLabel} empty again?`}
        confirmLabel="Yes, Mark No-Show"
        loading={noShowMut.isPending}
        onConfirm={() => noShowMut.mutate()}
        onCancel={() => setNoShowTarget(null)}
      />
    </div>
  );
}
