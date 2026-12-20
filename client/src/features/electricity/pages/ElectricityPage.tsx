import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Zap, Plus } from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { currentYearMonth, formatINR } from '@/utils';
import { Badge, Banner, Button, Input, LoadingState, Modal, Select } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader } from '@/components/shared';
import { extractRoomsFromBedMap, useBedMap } from '@/features/properties';
import { electricityService } from '../services/electricityService';
import { useElectricityBills, useInvalidateElectricity } from '../hooks/useElectricity';

export function ElectricityPage() {
  const invalidate = useInvalidateElectricity();
  const [month, setMonth] = useState(currentYearMonth());
  const [modalOpen, setModalOpen] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [form, setForm] = useState({
    roomId: '',
    billingMonth: currentYearMonth(),
    previousReading: '',
    currentReading: '',
    ratePerUnit: '9.00',
    addToInvoices: true,
    notes: '',
  });

  const { data: bills = [], isLoading, error, refetch } = useElectricityBills(month);
  const { data: bedMap = [] } = useBedMap();

  const rooms = extractRoomsFromBedMap(bedMap);
  const units = Math.max(
    0,
    (Number(form.currentReading) || 0) - (Number(form.previousReading) || 0)
  );
  const estTotal = units * (Number(form.ratePerUnit) || 0);

  const createMutation = useMutation({
    mutationFn: () =>
      electricityService.create({
        roomId: Number(form.roomId),
        billingMonth: form.billingMonth,
        previousReading: Number(form.previousReading),
        currentReading: Number(form.currentReading),
        ratePerUnit: Number(form.ratePerUnit),
        addToInvoices: form.addToInvoices,
        notes: form.notes || undefined,
      }),
    onSuccess: () => {
      invalidate();
      setModalOpen(false);
      setBanner({ type: 'success', msg: 'Electricity bill calculated, split equally, and applied.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Electricity Billing"
        subtitle="Sub-meter readings, exact equal splitting & invoice allocation"
        actions={
          <>
            <Input
              type="month"
              aria-label="Filter by billing month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              containerClassName="w-full sm:w-auto"
            />
            <Button
              onClick={() => setModalOpen(true)}
              leftIcon={<Plus className="h-4 w-4" />}
              className="w-full sm:w-auto"
            >
              Record Meter Reading
            </Button>
          </>
        }
      />

      {banner && <Banner type={banner.type} message={banner.msg} onClose={() => setBanner(null)} />}
      {isLoading && <LoadingState message="Loading electricity bills..." />}
      {error && <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />}
      {!isLoading && bills.length === 0 && (
        <EmptyState
          title="No electricity bills for this month"
          description="Record a room meter reading to calculate and split electricity charges."
        />
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {bills.map((b: any) => (
          <div key={b.id} className="card space-y-3 p-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-amber-50 p-2 text-amber-600 dark:bg-amber-950/50">
                  <Zap className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-semibold">
                    {b.propertyName} — Room {b.roomNumber}
                  </div>
                  <div className="text-xs text-slate-500">
                    {b.billingMonth} • {b.previousReading} → {b.currentReading} ({b.unitsConsumed}{' '}
                    units @ ₹{b.ratePerUnit})
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-base font-bold text-brand-600">{formatINR(b.totalAmount)}</div>
                <Badge
                  status={b.billedToInvoices ? 'PAID' : 'PENDING'}
                  label={b.billedToInvoices ? 'Added to Invoices' : 'Not Invoiced'}
                />
              </div>
            </div>
            <div className="space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
              {b.shares.map((s: any) => (
                <div key={s.id} className="flex justify-between text-xs">
                  <span>
                    {s.residentName}{' '}
                    {s.invoiceNumber ? (
                      <span className="text-slate-400">({s.invoiceNumber})</span>
                    ) : (
                      ''
                    )}
                  </span>
                  <span className="font-semibold">{formatINR(s.shareAmount)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Room Electricity Reading"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          <Select
            label="Room"
            required
            placeholderOption="Select Room"
            value={form.roomId}
            onChange={(e) => setForm({ ...form, roomId: e.target.value })}
            options={rooms.map((r) => ({ value: r.id, label: r.label }))}
          />
          <Input
            label="Billing Month"
            required
            type="month"
            value={form.billingMonth}
            onChange={(e) => setForm({ ...form, billingMonth: e.target.value })}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="Prev Reading"
              required
              type="number"
              step="0.01"
              placeholder="Prev Reading"
              value={form.previousReading}
              onChange={(e) => setForm({ ...form, previousReading: e.target.value })}
            />
            <Input
              label="Curr Reading"
              required
              type="number"
              step="0.01"
              placeholder="Curr Reading"
              value={form.currentReading}
              onChange={(e) => setForm({ ...form, currentReading: e.target.value })}
            />
            <Input
              label="Rate / Unit (₹)"
              required
              type="number"
              step="0.01"
              placeholder="Rate / Unit (₹)"
              value={form.ratePerUnit}
              onChange={(e) => setForm({ ...form, ratePerUnit: e.target.value })}
            />
          </div>
          <div className="rounded-button bg-brand-50 p-3 text-xs text-brand-800 dark:bg-brand-950/50 dark:text-brand-200">
            Units Consumed: <strong>{units.toFixed(2)}</strong> • Total Bill:{' '}
            <strong>{formatINR(estTotal)}</strong>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.addToInvoices}
              onChange={(e) => setForm({ ...form, addToInvoices: e.target.checked })}
            />
            Add split shares directly to existing monthly invoices
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createMutation.isPending}>
              Calculate &amp; Split
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
