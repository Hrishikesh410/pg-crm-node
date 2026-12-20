import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { UserPlus, LogOut, BellRing } from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { formatDisplayDate, formatINR, formatRelativeHint, formatShortDate, todayISO } from '@/utils';
import { Badge, Banner, Button, Card, Divider, Input, LoadingState, Modal } from '@/components/ui';
import { ConfirmDialog, EmptyState, ErrorState, PageHeader } from '@/components/shared';
import { extractAvailableBeds, useBedMap } from '@/features/properties';
import { useResidentsList } from '@/features/residents';
import { useBookingPrefill } from '@/features/bookings';
import { stayService } from '../services/stayService';
import { useInvalidateStays, useMoveOutPreview, useStaysList } from '../hooks/useStays';
import { MoveInModal, type MoveInFormState } from '../components/MoveInModal';
import { MoveOutModal, type CheckoutFormState } from '../components/MoveOutModal';
import { SettlementStatementModal } from '../components/SettlementStatementModal';

export function StaysPage() {
  const invalidateAll = useInvalidateStays();
  const [searchParams, setSearchParams] = useSearchParams();
  const bookingIdParam = searchParams.get('bookingId');
  const checkoutStayIdParam = searchParams.get('checkoutStayId');

  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [moveInOpen, setMoveInOpen] = useState(false);
  const [linkedBooking, setLinkedBooking] = useState<any>(null);
  const [moveInForm, setMoveInForm] = useState<MoveInFormState>({
    residentId: '',
    bedId: '',
    moveInDate: todayISO(),
    monthlyRent: '12000',
    expectedDeposit: '24000',
    depositReceived: '24000',
    depositMethod: 'UPI',
    depositReference: '',
  });

  const [noticeStay, setNoticeStay] = useState<any>(null);
  const [noticeDate, setNoticeDate] = useState(todayISO());

  const [checkoutStayId, setCheckoutStayId] = useState<number | null>(null);
  const [checkoutConfirm, setCheckoutConfirm] = useState(false);
  const [checkoutForm, setCheckoutForm] = useState<CheckoutFormState>({
    moveOutDate: todayISO(),
    checkoutReason: 'End of stay',
    depositDeduction: '0',
    deductionReason: '',
    refundMethod: 'BANK_TRANSFER',
    refundReference: '',
    settlementNotes: '',
  });
  const [settlement, setSettlement] = useState<any>(null);

  const { data: stays = [], isLoading, error, refetch } = useStaysList(statusFilter);
  const { data: residents = [] } = useResidentsList();
  const { data: bedMap = [] } = useBedMap();
  const { data: prefillBooking } = useBookingPrefill(bookingIdParam);
  const { data: checkoutPreview } = useMoveOutPreview(checkoutStayId);

  useEffect(() => {
    if (checkoutStayIdParam) {
      setCheckoutStayId(Number(checkoutStayIdParam));
    }
  }, [checkoutStayIdParam]);

  useEffect(() => {
    if (prefillBooking && bookingIdParam) {
      setLinkedBooking(prefillBooking);
      const remainingDeposit = Math.max(
        0,
        Number(prefillBooking.expectedDeposit || 0) - Number(prefillBooking.tokenHeld || 0)
      );
      setMoveInForm({
        residentId: String(prefillBooking.residentId),
        bedId: String(prefillBooking.bedId),
        moveInDate: todayISO(),
        monthlyRent: String(prefillBooking.monthlyRent),
        expectedDeposit: String(prefillBooking.expectedDeposit),
        depositReceived: String(remainingDeposit),
        depositMethod: 'UPI',
        depositReference: prefillBooking.bookingNumber,
      });
      setMoveInOpen(true);
    }
  }, [prefillBooking, bookingIdParam]);

  const availableBeds = extractAvailableBeds(bedMap, {
    includeReservedBedId: linkedBooking?.bedId ?? null,
    detailedLabel: true,
  });

  const moveInMutation = useMutation({
    mutationFn: () =>
      stayService.moveIn({
        residentId: Number(moveInForm.residentId),
        bedId: Number(moveInForm.bedId),
        moveInDate: moveInForm.moveInDate,
        monthlyRent: Number(moveInForm.monthlyRent),
        expectedDeposit: Number(moveInForm.expectedDeposit),
        depositReceived: Number(moveInForm.depositReceived || 0),
        depositMethod: moveInForm.depositMethod,
        depositReference: moveInForm.depositReference || undefined,
        bookingId: linkedBooking ? linkedBooking.id : null,
      }),
    onSuccess: () => {
      invalidateAll();
      setMoveInOpen(false);
      setLinkedBooking(null);
      if (bookingIdParam) setSearchParams({});
      setBanner({
        type: 'success',
        msg: linkedBooking
          ? 'Booking converted to Move-In and token adjusted against deposit.'
          : 'Resident moved in and bed assigned successfully.',
      });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const noticeMutation = useMutation({
    mutationFn: () => stayService.recordNotice(noticeStay.id, noticeDate || null),
    onSuccess: () => {
      invalidateAll();
      setNoticeStay(null);
      setBanner({ type: 'success', msg: 'Move-out notice recorded and displayed on Bed Map.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const moveOutMutation = useMutation({
    mutationFn: () =>
      stayService.moveOut(checkoutStayId!, {
        ...checkoutForm,
        depositDeduction: Number(checkoutForm.depositDeduction || 0),
      }),
    onSuccess: (data) => {
      invalidateAll();
      setCheckoutConfirm(false);
      setCheckoutStayId(null);
      setSettlement(data);
      setBanner({ type: 'success', msg: 'Checkout completed and bed released.' });
    },
    onError: (e) => {
      setCheckoutConfirm(false);
      setBanner({ type: 'error', msg: getErrorMessage(e) });
    },
  });

  const closeMoveIn = () => {
    setMoveInOpen(false);
    setLinkedBooking(null);
    if (bookingIdParam) setSearchParams({});
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Move-In & Move-Out"
        subtitle="Transactional bed allocation, notice period tracking, deposit & checkout settlement"
        actions={
          <Button
            onClick={() => {
              setLinkedBooking(null);
              setMoveInOpen(true);
            }}
            leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
          >
            New Move-In
          </Button>
        }
      />

      {banner && <Banner type={banner.type} message={banner.msg} onClose={() => setBanner(null)} />}

      <div className="flex flex-wrap gap-2">
        {['ACTIVE', 'CHECKED_OUT', ''].map((st) => (
          <Button
            key={st || 'ALL'}
            size="sm"
            variant={statusFilter === st ? 'primary' : 'secondary'}
            onClick={() => setStatusFilter(st)}
          >
            {st === 'ACTIVE' ? 'Active Stays' : st === 'CHECKED_OUT' ? 'Checked Out' : 'All History'}
          </Button>
        ))}
      </div>

      {isLoading && <LoadingState message="Loading stays..." />}
      {error && <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />}
      {!isLoading && stays.length === 0 && (
        <EmptyState
          title="No stays found"
          description="Start a new move-in to assign an available bed to a resident."
        />
      )}

      {!isLoading && stays.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {stays.map((s: any) => (
            <Card key={s.id} className="space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {s.residentName}
                  </div>
                  <div className="text-xs text-slate-500">
                    {s.propertyName} • Room {s.roomNumber} / Bed {s.bedLabel}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {s.expectedMoveOutDate && s.status === 'ACTIVE' && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      Leaving {formatShortDate(s.expectedMoveOutDate)}
                    </span>
                  )}
                  <Badge status={s.status} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
                <div>
                  Move-in: <span className="font-medium">{formatDisplayDate(s.moveInDate)}</span>
                </div>
                <div>
                  Monthly Rent: <span className="font-medium">{formatINR(s.monthlyRent)}</span>
                </div>
                <div>
                  Expected Deposit:{' '}
                  <span className="font-medium">{formatINR(s.expectedDeposit)}</span>
                </div>
                {s.expectedMoveOutDate && s.status === 'ACTIVE' && (
                  <div>
                    Notice Date:{' '}
                    <span className="font-medium text-amber-700 dark:text-amber-300">
                      {formatDisplayDate(s.expectedMoveOutDate)} (
                      {formatRelativeHint(s.expectedMoveOutDate)})
                    </span>
                  </div>
                )}
                {s.moveOutDate && (
                  <div>
                    Move-out:{' '}
                    <span className="font-medium">{formatDisplayDate(s.moveOutDate)}</span>
                  </div>
                )}
              </div>
              {s.status === 'ACTIVE' && (
                <>
                  <Divider />
                  <div className="flex justify-end gap-2">
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => {
                        setNoticeStay(s);
                        setNoticeDate(s.expectedMoveOutDate || todayISO());
                      }}
                      className="text-amber-700 dark:text-amber-300"
                      leftIcon={<BellRing className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      {s.expectedMoveOutDate ? 'Update Notice' : 'Give Notice'}
                    </Button>
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => setCheckoutStayId(s.id)}
                      className="text-rose-600 dark:text-rose-400"
                      leftIcon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Move-Out &amp; Settle
                    </Button>
                  </div>
                </>
              )}
            </Card>
          ))}
        </div>
      )}

      <MoveInModal
        open={moveInOpen}
        linkedBooking={linkedBooking}
        form={moveInForm}
        residents={residents}
        availableBeds={availableBeds}
        isPending={moveInMutation.isPending}
        onChange={setMoveInForm}
        onSubmit={() => moveInMutation.mutate()}
        onClose={closeMoveIn}
      />

      {/* Give Notice Modal */}
      <Modal
        open={noticeStay !== null}
        onClose={() => setNoticeStay(null)}
        title={`Record Move-Out Notice — ${noticeStay?.residentName}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            noticeMutation.mutate();
          }}
          className="space-y-3"
        >
          <p className="text-xs text-slate-500">
            Sets the expected move-out date and displays a "Leaving DD Mon" tag on the Visual Bed
            Map.
          </p>
          <Input
            label="Expected Move-Out Date"
            required
            type="date"
            value={noticeDate}
            onChange={(e) => setNoticeDate(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setNoticeStay(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={noticeMutation.isPending}>
              Save Notice
            </Button>
          </div>
        </form>
      </Modal>

      <MoveOutModal
        open={checkoutStayId !== null}
        preview={checkoutPreview}
        form={checkoutForm}
        onChange={setCheckoutForm}
        onProceed={() => setCheckoutConfirm(true)}
        onClose={() => setCheckoutStayId(null)}
      />

      <ConfirmDialog
        open={checkoutConfirm}
        title="Confirm Resident Checkout"
        message="This will close the active stay, release the bed to Available, and record the final settlement. All historical records will be preserved."
        confirmLabel="Complete Checkout"
        loading={moveOutMutation.isPending}
        onConfirm={() => moveOutMutation.mutate()}
        onCancel={() => setCheckoutConfirm(false)}
      />

      <SettlementStatementModal settlement={settlement} onClose={() => setSettlement(null)} />
    </div>
  );
}
