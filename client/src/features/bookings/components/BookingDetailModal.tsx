import React from 'react';
import { Badge, Modal } from '@/components/ui';
import { formatDisplayDate, formatINR } from '@/utils';

export interface BookingDetailModalProps {
  booking: any;
  onClose: () => void;
}

export function BookingDetailModal({ booking, onClose }: BookingDetailModalProps) {
  return (
    <Modal
      open={booking !== null}
      onClose={onClose}
      title={`Booking ${booking?.bookingNumber} — Token Ledger`}
      wide
    >
      {booking && (
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/60 sm:grid-cols-2">
            <div>
              <span className="text-slate-500">Person</span>
              <div className="font-semibold">
                {booking.residentName} ({booking.residentMobile})
              </div>
            </div>
            <div>
              <span className="text-slate-500">Bed</span>
              <div className="font-semibold">
                {booking.bedLabel
                  ? `${booking.propertyName} • Room ${booking.roomNumber} / ${booking.bedLabel}`
                  : 'Not assigned yet'}
              </div>
            </div>
            <div>
              <span className="text-slate-500">Move-In Date</span>
              <div className="font-semibold">{formatDisplayDate(booking.expectedMoveInDate)}</div>
            </div>
            <div>
              <span className="text-slate-500">Hold Until</span>
              <div className="font-semibold">{formatDisplayDate(booking.holdUntilDate)}</div>
            </div>
            <div>
              <span className="text-slate-500">Token Held</span>
              <div className="font-bold text-brand-600">{formatINR(booking.tokenHeld)}</div>
            </div>
          </div>
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase text-slate-500">Token Ledger</h4>
            <div className="space-y-1.5">
              {booking.tokenLedger.map((tx: any) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between rounded border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                >
                  <div>
                    <Badge status={tx.transactionType} />{' '}
                    <span className="ml-2 text-slate-500">
                      {formatDisplayDate(tx.transactionDate)}
                    </span>
                    <div className="mt-0.5 text-[11px] text-slate-500">{tx.reason}</div>
                  </div>
                  <span className="font-bold">{formatINR(tx.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
