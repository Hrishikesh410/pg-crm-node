import React from 'react';
import { Button, Input, Modal } from '@/components/ui';
import { formatINR } from '@/utils';

export interface CheckoutFormState {
  moveOutDate: string;
  checkoutReason: string;
  depositDeduction: string;
  deductionReason: string;
  refundMethod: string;
  refundReference: string;
  settlementNotes: string;
}

export interface MoveOutModalProps {
  open: boolean;
  preview: any;
  form: CheckoutFormState;
  onChange: (next: CheckoutFormState) => void;
  onProceed: () => void;
  onClose: () => void;
}

export function MoveOutModal({
  open,
  preview,
  form,
  onChange,
  onProceed,
  onClose,
}: MoveOutModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Move-Out & Final Settlement" wide>
      {preview && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-button bg-surface-muted p-4 text-sm sm:grid-cols-2">
            <div>
              <span className="text-xs text-slate-500">Resident</span>
              <div className="font-semibold">{preview.residentName}</div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Room / Bed</span>
              <div className="font-semibold">
                Room {preview.roomNumber} / {preview.bedLabel}
              </div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Pending Rent Dues</span>
              <div className="font-bold text-rose-600">{formatINR(preview.pendingRentDues)}</div>
            </div>
            <div>
              <span className="text-xs text-slate-500">Current Deposit Held</span>
              <div className="font-bold text-emerald-700 dark:text-emerald-400">
                {formatINR(preview.currentDepositBalance)}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Checkout Date"
              required
              type="date"
              value={form.moveOutDate}
              onChange={(e) => onChange({ ...form, moveOutDate: e.target.value })}
            />
            <Input
              label="Deposit Deduction (₹)"
              type="number"
              min={0}
              value={form.depositDeduction}
              onChange={(e) => onChange({ ...form, depositDeduction: e.target.value })}
            />
            <Input
              label="Checkout Reason"
              required
              placeholder="e.g., Relocating to another city"
              containerClassName="sm:col-span-2"
              value={form.checkoutReason}
              onChange={(e) => onChange({ ...form, checkoutReason: e.target.value })}
            />
            <Input
              label="Deduction Reason (if any)"
              placeholder="e.g., Wall repainting / key replacement"
              containerClassName="sm:col-span-2"
              value={form.deductionReason}
              onChange={(e) => onChange({ ...form, deductionReason: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="danger" onClick={onProceed}>
              Proceed to Checkout
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
