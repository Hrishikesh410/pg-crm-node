import React from 'react';
import { Badge, Button, Input, LoadingState, Modal, Select } from '@/components/ui';
import { formatINR } from '@/utils';

export interface GenerateInvoicesModalProps {
  open: boolean;
  genMonth: string;
  genPropId: string;
  properties: any[];
  preview: any[];
  previewLoading: boolean;
  isGenerating: boolean;
  onMonthChange: (val: string) => void;
  onPropertyChange: (val: string) => void;
  onGenerate: () => void;
  onClose: () => void;
}

export function GenerateInvoicesModal({
  open,
  genMonth,
  genPropId,
  properties,
  preview,
  previewLoading,
  isGenerating,
  onMonthChange,
  onPropertyChange,
  onGenerate,
  onClose,
}: GenerateInvoicesModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Preview & Generate Monthly Rent Invoices" wide>
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap">
          <Input
            type="month"
            aria-label="Billing month"
            value={genMonth}
            onChange={(e) => onMonthChange(e.target.value)}
            containerClassName="w-full sm:w-auto"
          />
          <Select
            aria-label="Filter preview by property"
            value={genPropId}
            onChange={(e) => onPropertyChange(e.target.value)}
            placeholderOption="All Properties"
            options={properties.map((p: any) => ({ value: p.id, label: p.name }))}
            containerClassName="w-full sm:w-auto"
          />
        </div>
        {previewLoading && <LoadingState message="Calculating rent & proration..." />}
        {!previewLoading && (
          <div className="max-h-72 overflow-x-auto overflow-y-auto rounded-button border border-theme-border">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted text-slate-600 dark:text-slate-300">
                <tr>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Resident</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Room / Bed</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">Calculated Rent</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-theme-border">
                {preview.map((item: any) => (
                  <tr key={item.stayId}>
                    <td className="px-3 py-2.5 font-medium">{item.residentName}</td>
                    <td className="px-3 py-2.5">{item.roomBed}</td>
                    <td className="px-3 py-2.5 text-right font-semibold">
                      {formatINR(item.calculatedRent)}{' '}
                      {item.prorated && (
                        <span className="text-amber-600">({item.billableDays}d)</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {item.alreadyExists ? (
                        <Badge status="VOID" label="Already Billed" />
                      ) : (
                        <Badge status="AVAILABLE" label="Will Generate" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onGenerate} loading={isGenerating}>
            Generate New Invoices
          </Button>
        </div>
      </div>
    </Modal>
  );
}
