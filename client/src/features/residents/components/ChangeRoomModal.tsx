import React from 'react';
import { Button, Input, Modal, Select } from '@/components/ui';
import { formatINR } from '@/utils';

export interface ChangeRoomFormState {
  newBedId: string;
  changeDate: string;
  newMonthlyRent: string;
  notes: string;
}

export interface ChangeRoomModalProps {
  open: boolean;
  emptyBeds: any[];
  form: ChangeRoomFormState;
  onChange: (next: ChangeRoomFormState) => void;
  onReview: () => void;
  onClose: () => void;
}

export function ChangeRoomModal({
  open,
  emptyBeds,
  form,
  onChange,
  onReview,
  onClose,
}: ChangeRoomModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Change Room">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onReview();
        }}
        className="space-y-4"
      >
        <Select
          label="Choose new empty bed"
          required
          placeholderOption="Choose an empty bed"
          value={form.newBedId}
          onChange={(e) => {
            const b = emptyBeds.find((x: any) => String(x.bedId) === e.target.value);
            onChange({
              ...form,
              newBedId: e.target.value,
              newMonthlyRent: b ? String(b.monthlyRent) : '',
            });
          }}
          options={emptyBeds.map((b: any) => ({
            value: b.bedId,
            label: `${b.bedLabel}, Room ${b.roomNumber}, ${formatINR(b.monthlyRent)} (${b.propertyName})`,
          }))}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Change Date"
            required
            type="date"
            value={form.changeDate}
            onChange={(e) => onChange({ ...form, changeDate: e.target.value })}
          />
          <Input
            label="New Monthly Rent (₹)"
            required
            type="number"
            min={1}
            value={form.newMonthlyRent}
            onChange={(e) => onChange({ ...form, newMonthlyRent: e.target.value })}
          />
        </div>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Rent for this month will be automatically split (prorated) between the old bed and the new
          bed. Deposit and stay history are kept intact.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Review Change</Button>
        </div>
      </form>
    </Modal>
  );
}
