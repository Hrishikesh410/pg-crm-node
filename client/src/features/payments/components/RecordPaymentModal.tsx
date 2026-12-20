import React from 'react';
import { Button, Input, Modal, Select } from '@/components/ui';
import { formatINR } from '@/utils';
import { PAYMENT_METHODS } from '@/constants';

export interface RecordPaymentFormState {
  amount: string;
  paymentDate: string;
  paymentMethod: string;
  referenceNumber: string;
  notes: string;
}

export interface RecordPaymentModalProps {
  invoice: any;
  form: RecordPaymentFormState;
  isPending: boolean;
  onChange: (next: RecordPaymentFormState) => void;
  onSubmit: () => void;
  onClose: () => void;
}

export function RecordPaymentModal({
  invoice,
  form,
  isPending,
  onChange,
  onSubmit,
  onClose,
}: RecordPaymentModalProps) {
  return (
    <Modal open={invoice !== null} onClose={onClose} title="Record Rent Payment">
      {invoice && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          className="space-y-3"
        >
          <div className="rounded-button bg-surface-muted p-3 text-xs">
            <div>
              <strong>{invoice.residentName}</strong> • {invoice.invoiceNumber}
            </div>
            <div className="mt-1">
              Total: {formatINR(invoice.totalAmount)} • Balance Due:{' '}
              <strong className="text-rose-600">{formatINR(invoice.balanceDue)}</strong>
            </div>
          </div>
          <Input
            label="Amount (₹) — supports partial payment"
            required
            type="number"
            step="0.01"
            min="0.01"
            max={invoice.balanceDue}
            value={form.amount}
            onChange={(e) => onChange({ ...form, amount: e.target.value })}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Payment Date"
              required
              type="date"
              value={form.paymentDate}
              onChange={(e) => onChange({ ...form, paymentDate: e.target.value })}
            />
            <Select
              label="Method"
              value={form.paymentMethod}
              onChange={(e) => onChange({ ...form, paymentMethod: e.target.value })}
              options={PAYMENT_METHODS.map((m) => ({ value: m.id, label: m.label }))}
            />
          </div>
          <Input
            label="UTR / Reference Number"
            placeholder="UTR / Reference Number"
            value={form.referenceNumber}
            onChange={(e) => onChange({ ...form, referenceNumber: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={isPending}>
              Save Payment
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
