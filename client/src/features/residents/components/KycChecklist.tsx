import React from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';

export interface KycChecklistProps {
  hasIdProof: boolean;
  hasAgreement: boolean;
  hasEmergencyContact: boolean;
  onAddIdProof: () => void;
  onAddAgreement: () => void;
  onAddEmergencyContact: () => void;
}

export function KycChecklist({
  hasIdProof,
  hasAgreement,
  hasEmergencyContact,
  onAddIdProof,
  onAddAgreement,
  onAddEmergencyContact,
}: KycChecklistProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50">
      <div className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
        KYC Checklist
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <ChecklistItem label="ID proof" done={hasIdProof} onAdd={onAddIdProof} />
        <ChecklistItem label="Agreement" done={hasAgreement} onAdd={onAddAgreement} />
        <ChecklistItem
          label="Emergency contact"
          done={hasEmergencyContact}
          onAdd={onAddEmergencyContact}
        />
      </div>
    </div>
  );
}

function ChecklistItem({
  label,
  done,
  onAdd,
}: {
  label: string;
  done: boolean;
  onAdd: () => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center gap-2 text-xs font-semibold">
        {done ? (
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        ) : (
          <XCircle className="h-4 w-4 text-rose-500" />
        )}
        <span>{label}</span>
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="rounded-md bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-100 dark:bg-brand-950/60 dark:text-brand-300"
      >
        {done ? 'Update' : 'Add'}
      </button>
    </div>
  );
}
