import React from 'react';
import { Button, Input, Modal, Select } from '@/components/ui';
import { formatINR } from '@/utils';
import { PAYMENT_METHODS } from '@/constants';

export interface MoveInFormState {
  residentId: string;
  bedId: string;
  moveInDate: string;
  monthlyRent: string;
  expectedDeposit: string;
  depositReceived: string;
  depositMethod: string;
  depositReference: string;
}

export interface MoveInModalProps {
  open: boolean;
  linkedBooking: any;
  form: MoveInFormState;
  residents: any[];
  availableBeds: { id: number; label: string; baseRent: number }[];
  isPending: boolean;
  onChange: (next: MoveInFormState) => void;
  onSubmit: () => void;
  onClose: () => void;
}

export function MoveInModal({
  open,
  linkedBooking,
  form,
  residents,
  availableBeds,
  isPending,
  onChange,
  onSubmit,
  onClose,
}: MoveInModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        linkedBooking ? `Move-In from Booking ${linkedBooking.bookingNumber}` : 'New Resident Move-In'
      }
      wide
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="space-y-3"
      >
        {linkedBooking && (
          <div className="rounded-button border border-brand-200 bg-brand-50 p-3 text-xs text-brand-800 dark:border-brand-900 dark:bg-brand-950/50 dark:text-brand-200">
            Converting booking <strong>{linkedBooking.bookingNumber}</strong>. Token Held (
            <strong>{formatINR(linkedBooking.tokenHeld)}</strong>) will be automatically adjusted
            against the Security Deposit in the same transaction.
          </div>
        )}
        <Select
          label="Resident"
          required
          disabled={Boolean(linkedBooking)}
          placeholderOption="Select Resident"
          value={form.residentId}
          onChange={(e) => onChange({ ...form, residentId: e.target.value })}
          options={residents
            .filter(
              (r: any) =>
                r.status !== 'ACTIVE' || (linkedBooking && r.id === linkedBooking.residentId)
            )
            .map((r: any) => ({ value: r.id, label: `${r.fullName} (${r.mobile})` }))}
        />
        <Select
          label="Available Bed"
          required
          disabled={Boolean(linkedBooking)}
          placeholderOption="Select Available Bed"
          value={form.bedId}
          onChange={(e) => {
            const bed = availableBeds.find((b) => String(b.id) === e.target.value);
            onChange({
              ...form,
              bedId: e.target.value,
              monthlyRent: bed ? String(bed.baseRent) : form.monthlyRent,
            });
          }}
          options={availableBeds.map((b) => ({ value: b.id, label: b.label }))}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input
            label="Move-in Date"
            required
            type="date"
            value={form.moveInDate}
            onChange={(e) => onChange({ ...form, moveInDate: e.target.value })}
          />
          <Input
            label="Monthly Rent (₹)"
            required
            type="number"
            min={1}
            value={form.monthlyRent}
            onChange={(e) => onChange({ ...form, monthlyRent: e.target.value })}
          />
          <Input
            label="Expected Deposit (₹)"
            required
            type="number"
            min={0}
            value={form.expectedDeposit}
            onChange={(e) => onChange({ ...form, expectedDeposit: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input
            label={linkedBooking ? 'Additional Deposit Now (₹)' : 'Deposit Received Now (₹)'}
            type="number"
            min={0}
            value={form.depositReceived}
            onChange={(e) => onChange({ ...form, depositReceived: e.target.value })}
          />
          <Select
            label="Method"
            value={form.depositMethod}
            onChange={(e) => onChange({ ...form, depositMethod: e.target.value })}
            options={PAYMENT_METHODS.map((m) => ({ value: m.id, label: m.label }))}
          />
          <Input
            label="Reference #"
            placeholder="e.g., UTR12345"
            value={form.depositReference}
            onChange={(e) => onChange({ ...form, depositReference: e.target.value })}
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isPending}>
            Confirm Move-In
          </Button>
        </div>
      </form>
    </Modal>
  );
}
