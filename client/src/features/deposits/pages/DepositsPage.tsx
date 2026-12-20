import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { formatINR, todayISO } from '@/utils';
import { PAYMENT_METHODS } from '@/constants';
import { Badge, Banner, Button, Input, LoadingState, Modal, Select } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader } from '@/components/shared';
import { depositService } from '../services/depositService';
import { useDepositsSummary, useInvalidateDeposits } from '../hooks/useDeposits';

export function DepositsPage() {
  const invalidate = useInvalidateDeposits();
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [txModal, setTxModal] = useState<any>(null);
  const [form, setForm] = useState({
    transactionType: 'RECEIVED',
    amount: '',
    transactionDate: todayISO(),
    paymentMethod: 'UPI',
    referenceNumber: '',
    reason: '',
  });

  const { data: summaries = [], isLoading, error, refetch } = useDepositsSummary();

  const txMutation = useMutation({
    mutationFn: () =>
      depositService.recordTransaction({
        stayId: txModal.stayId,
        transactionType: form.transactionType,
        amount: Number(form.amount),
        transactionDate: form.transactionDate,
        paymentMethod: form.paymentMethod,
        referenceNumber: form.referenceNumber || undefined,
        reason: form.reason || undefined,
      }),
    onSuccess: () => {
      invalidate();
      setTxModal(null);
      setBanner({ type: 'success', msg: 'Deposit transaction recorded.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security Deposits"
        subtitle="Track expected deposits, receipts, deductions, refunds & held balances"
      />

      {banner && <Banner type={banner.type} message={banner.msg} onClose={() => setBanner(null)} />}
      {isLoading && <LoadingState message="Loading deposits..." />}
      {error && <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />}
      {!isLoading && summaries.length === 0 && (
        <EmptyState
          title="No deposit records"
          description="Security deposit ledgers are created when residents move in."
        />
      )}

      {!isLoading && summaries.length > 0 && (
        <>
          {/* Desktop & Tablet Table */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-4 py-3">Resident / Bed</th>
                  <th className="px-4 py-3 text-right">Expected</th>
                  <th className="px-4 py-3 text-right">Received</th>
                  <th className="px-4 py-3 text-right">Deductions</th>
                  <th className="px-4 py-3 text-right">Refunds</th>
                  <th className="px-4 py-3 text-right">Held Balance</th>
                  <th className="px-4 py-3">Stay</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {summaries.map((d: any) => (
                  <tr key={d.stayId}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{d.residentName}</div>
                      <div className="text-xs text-slate-500">
                        {d.propertyName} • {d.bedLabel}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">{formatINR(d.expectedDeposit)}</td>
                    <td className="px-4 py-3 text-right font-medium text-emerald-600">
                      {formatINR(d.receivedAmount)}
                    </td>
                    <td className="px-4 py-3 text-right text-amber-600">{formatINR(d.deductions)}</td>
                    <td className="px-4 py-3 text-right text-sky-600">{formatINR(d.refunds)}</td>
                    <td className="px-4 py-3 text-right font-bold">{formatINR(d.currentBalance)}</td>
                    <td className="px-4 py-3">
                      <Badge status={d.stayStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="xs"
                        variant="secondary"
                        onClick={() => {
                          setTxModal(d);
                          setForm({
                            transactionType: 'RECEIVED',
                            amount: '',
                            transactionDate: todayISO(),
                            paymentMethod: 'UPI',
                            referenceNumber: '',
                            reason: '',
                          });
                        }}
                        leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        Entry
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {summaries.map((d: any) => (
              <div key={d.stayId} className="card space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-900 dark:text-white">
                      {d.residentName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {d.propertyName} • {d.bedLabel}
                    </div>
                  </div>
                  <Badge status={d.stayStatus} />
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
                  <div>
                    <div className="text-[11px] text-slate-500">Expected</div>
                    <div className="font-medium">{formatINR(d.expectedDeposit)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Received</div>
                    <div className="font-medium text-emerald-600">{formatINR(d.receivedAmount)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Deductions</div>
                    <div className="text-amber-600">{formatINR(d.deductions)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Refunds</div>
                    <div className="text-sky-600">{formatINR(d.refunds)}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <div>
                    <div className="text-[11px] text-slate-500">Held Balance</div>
                    <div className="text-base font-bold text-slate-900 dark:text-white">
                      {formatINR(d.currentBalance)}
                    </div>
                  </div>
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => {
                      setTxModal(d);
                      setForm({
                        transactionType: 'RECEIVED',
                        amount: '',
                        transactionDate: todayISO(),
                        paymentMethod: 'UPI',
                        referenceNumber: '',
                        reason: '',
                      });
                    }}
                    leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    Add Entry
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <Modal
        open={txModal !== null}
        onClose={() => setTxModal(null)}
        title={`Deposit Transaction — ${txModal?.residentName}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            txMutation.mutate();
          }}
          className="space-y-3"
        >
          <Select
            label="Transaction Type"
            value={form.transactionType}
            onChange={(e) => setForm({ ...form, transactionType: e.target.value })}
            options={[
              { value: 'RECEIVED', label: 'Deposit Received' },
              { value: 'DEDUCTION', label: 'Deposit Deduction' },
              { value: 'REFUND', label: 'Deposit Refund' },
            ]}
          />
          <Input
            label="Amount (₹)"
            required
            type="number"
            step="0.01"
            min="0.01"
            placeholder="Amount (₹)"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Date"
              type="date"
              value={form.transactionDate}
              onChange={(e) => setForm({ ...form, transactionDate: e.target.value })}
            />
            <Select
              label="Payment Method"
              value={form.paymentMethod}
              onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
              options={PAYMENT_METHODS.map((m) => ({ value: m.id, label: m.label }))}
            />
          </div>
          <Input
            label="Reason / Notes"
            placeholder="Reason / Notes"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setTxModal(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={txMutation.isPending}>
              Record Transaction
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
