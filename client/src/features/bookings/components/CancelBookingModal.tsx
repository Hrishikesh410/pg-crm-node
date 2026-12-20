import React from 'react';
import { Button, Input, Modal, Select } from '@/components/ui';
import { formatINR } from '@/utils';

export interface CancelBookingFormState {
  refundMode: 'FULL' | 'PARTIAL' | 'FORFEIT';
  partialRefundAmount: string;
  refundMethod: string;
  referenceNumber: string;
  reason: string;
}

export interface CancelBookingModalProps {
  target: any;
  form: CancelBookingFormState;
  preview: any;
  onChange: (next: CancelBookingFormState) => void;
  onProceed: () => void;
  onClose: () => void;
}

export function CancelBookingModal({
  target,
  form,
  preview,
  onChange,
  onProceed,
  onClose,
}: CancelBookingModalProps) {
  return (
    <Modal open={target !== null} onClose={onClose} title={`Cancel Booking ${target?.bookingNumber}`}>
      {target && (
        <div className="space-y-3">
          <Select
            label="Token Refund"
            required
            value={form.refundMode}
            onChange={(e) => onChange({ ...form, refundMode: e.target.value as any })}
            options={[
              { value: 'FULL', label: 'Full Refund' },
              { value: 'PARTIAL', label: 'Partial Refund' },
              { value: 'FORFEIT', label: 'Forfeit Full Token' },
            ]}
          />
          {form.refundMode === 'PARTIAL' && (
            <Input
              label="Refund Amount (₹)"
              required
              type="number"
              min={0}
              max={target.tokenHeld}
              value={form.partialRefundAmount}
              onChange={(e) => onChange({ ...form, partialRefundAmount: e.target.value })}
            />
          )}
          {preview && (
            <div className="space-y-1 rounded-button bg-surface-muted p-3 text-xs">
              <div className="flex justify-between">
                <span>Token Held:</span>
                <strong>{formatINR(preview.tokenHeld)}</strong>
              </div>
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>Refund to Person:</span>
                <strong>{formatINR(preview.refundAmount)}</strong>
              </div>
              <div className="flex justify-between text-rose-600 dark:text-rose-400">
                <span>Forfeited:</span>
                <strong>{formatINR(preview.forfeitAmount)}</strong>
              </div>
            </div>
          )}
          <Input
            label="Reason"
            required
            placeholder="e.g., Plans changed"
            value={form.reason}
            onChange={(e) => onChange({ ...form, reason: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={onClose}>
              Back
            </Button>
            <Button variant="danger" disabled={!form.reason.trim()} onClick={onProceed}>
              Cancel Booking
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
