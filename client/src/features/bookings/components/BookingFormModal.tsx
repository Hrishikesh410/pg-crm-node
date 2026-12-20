import React from 'react';
import { Banner, Button, Input, Modal, Select } from '@/components/ui';
import { formatINR, todayISO } from '@/utils';
import { PAYMENT_METHODS } from '@/constants';

export interface BookingFormState {
  fullName: string;
  mobile: string;
  bedId: string;
  expectedMoveInDate: string;
  holdUntilDate: string;
  tokenAmount: string;
  tokenMethod: string;
}

export interface BookingFormModalProps {
  open: boolean;
  editingBooking: any;
  form: BookingFormState;
  formError: string | null;
  availableBeds: { id: number; label: string; baseRent: number }[];
  isPending: boolean;
  onChange: (next: BookingFormState) => void;
  onSubmit: () => void;
  onClose: () => void;
}

export function BookingFormModal({
  open,
  editingBooking,
  form,
  formError,
  availableBeds,
  isPending,
  onChange,
  onSubmit,
  onClose,
}: BookingFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingBooking ? `Edit Booking ${editingBooking.bookingNumber}` : 'New Booking'}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="space-y-4"
      >
        {formError && <Banner type="error" message={formError} />}
        <Input
          label="Full name"
          required
          placeholder="e.g., Rohan Kulkarni"
          value={form.fullName}
          onChange={(e) => onChange({ ...form, fullName: e.target.value })}
        />
        <Input
          label="Mobile number"
          required
          placeholder="e.g., 9876543210"
          hint={
            !editingBooking
              ? 'Resident profile is created automatically. KYC can be added later.'
              : undefined
          }
          value={form.mobile}
          onChange={(e) => onChange({ ...form, mobile: e.target.value })}
        />
        <Select
          label="Empty Bed (optional)"
          hint="Assign or switch the bed anytime here."
          value={form.bedId}
          onChange={(e) => onChange({ ...form, bedId: e.target.value })}
        >
          <option value="">Assign later (leave empty)</option>
          {editingBooking?.bedId && (
            <option value={editingBooking.bedId}>
              {editingBooking.bedLabel}, Room {editingBooking.roomNumber} (
              {editingBooking.propertyName}) [Current]
            </option>
          )}
          {availableBeds
            .filter((b) => b.id !== editingBooking?.bedId)
            .map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
        </Select>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Move-in date (optional)"
            type="date"
            min={editingBooking ? undefined : todayISO()}
            hint="Change to reschedule arrival"
            value={form.expectedMoveInDate}
            onChange={(e) => onChange({ ...form, expectedMoveInDate: e.target.value })}
          />
          <Input
            label="Hold until date (optional)"
            type="date"
            min={editingBooking ? undefined : todayISO()}
            hint="Change to extend bed hold"
            value={form.holdUntilDate}
            onChange={(e) => onChange({ ...form, holdUntilDate: e.target.value })}
          />
        </div>

        {!editingBooking ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Token amount (optional)"
              type="number"
              min={0}
              placeholder="e.g., 5000"
              value={form.tokenAmount}
              onChange={(e) => onChange({ ...form, tokenAmount: e.target.value })}
            />
            <Select
              label="Paid by"
              value={form.tokenMethod}
              onChange={(e) => onChange({ ...form, tokenMethod: e.target.value })}
              options={PAYMENT_METHODS.map((m) => ({ value: m.id, label: m.shortLabel }))}
            />
          </div>
        ) : (
          <div className="rounded-button bg-surface-muted px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
            Token Held: <strong>{formatINR(editingBooking.tokenHeld)}</strong> (Token ledger entries
            are kept immutable for audit safety.)
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isPending} className="px-6">
            {isPending ? 'Saving...' : editingBooking ? 'Save Changes' : 'Save Booking'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
