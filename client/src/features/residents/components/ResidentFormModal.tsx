import React from 'react';
import { Button, Input, Modal } from '@/components/ui';

export interface ResidentFormModalProps {
  open: boolean;
  isEditing: boolean;
  form: any;
  isPending: boolean;
  onChange: (next: any) => void;
  onSubmit: () => void;
  onClose: () => void;
}

export function ResidentFormModal({
  open,
  isEditing,
  form,
  isPending,
  onChange,
  onSubmit,
  onClose,
}: ResidentFormModalProps) {
  return (
    <Modal open={open} onClose={onClose} title={isEditing ? 'Edit Resident' : 'Add Resident'} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        <Input
          label="Full Name"
          required
          placeholder="e.g., Rohan Kulkarni"
          value={form.fullName}
          onChange={(e) => onChange({ ...form, fullName: e.target.value })}
        />
        <Input
          label="Mobile Number"
          required
          placeholder="e.g., 9876543210"
          value={form.mobile}
          onChange={(e) => onChange({ ...form, mobile: e.target.value })}
        />
        <Input
          label="Emergency Contact Name"
          placeholder="Parent / Guardian Name"
          value={form.emergencyContactName || ''}
          onChange={(e) => onChange({ ...form, emergencyContactName: e.target.value })}
        />
        <Input
          label="Emergency Contact Phone"
          placeholder="9900112233"
          value={form.emergencyContactPhone || ''}
          onChange={(e) => onChange({ ...form, emergencyContactPhone: e.target.value })}
        />
        <Input
          label="Email"
          type="email"
          placeholder="rohan@example.in"
          value={form.email || ''}
          onChange={(e) => onChange({ ...form, email: e.target.value })}
        />
        <Input
          label="ID Document Number"
          placeholder="Aadhaar / PAN number"
          value={form.idDocumentNumber || ''}
          onChange={(e) => onChange({ ...form, idDocumentNumber: e.target.value })}
        />
        <Input
          label="Permanent Address"
          placeholder="House No, Street, City"
          containerClassName="sm:col-span-2"
          value={form.permanentAddress || ''}
          onChange={(e) => onChange({ ...form, permanentAddress: e.target.value })}
        />
        <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isPending}>
            Save Resident
          </Button>
        </div>
      </form>
    </Modal>
  );
}
