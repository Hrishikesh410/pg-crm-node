import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, MessageCircle } from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { buildWhatsAppUrl, formatDisplayDate, formatINR, todayISO } from '@/utils';
import { PAYMENT_METHODS, type PaymentMethod } from '@/constants';
import { Banner, Button, Divider, Input, Modal } from '@/components/ui';
import { ConfirmDialog } from '@/components/shared';
import { paymentService } from '../services/paymentService';
import { useInvalidatePayments } from '../hooks/usePayments';

export interface QuickPayTarget {
  residentId: number;
  residentName: string;
  mobile: string;
  amountDue: number;
  unpaidInvoices: { id: number; invoiceNumber: string; billingMonth: string; balanceDue: number }[];
}

export interface QuickPaymentModalProps {
  target: QuickPayTarget | null;
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}

export function QuickPaymentModal({ target, onClose, onSuccess }: QuickPaymentModalProps) {
  const invalidatePayments = useInvalidatePayments();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('UPI');
  const [reference, setReference] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<any>(null);

  useEffect(() => {
    if (target) {
      setAmount(String(target.amountDue));
      setMethod('UPI');
      setReference('');
      setError(null);
      setReceipt(null);
    }
  }, [target]);

  const buildAllocations = (payAmount: number) => {
    if (!target) return [];
    let remaining = Math.round(payAmount * 100);
    const allocs: { invoiceId: number; amount: number }[] = [];
    for (const inv of target.unpaidInvoices) {
      if (remaining <= 0) break;
      const duePaise = Math.round(Number(inv.balanceDue) * 100);
      const take = Math.min(remaining, duePaise);
      if (take > 0) {
        allocs.push({ invoiceId: inv.id, amount: take / 100 });
        remaining -= take;
      }
    }
    return allocs;
  };

  const payMut = useMutation({
    mutationFn: () => {
      const num = Number(amount);
      return paymentService.recordPayment({
        residentId: target!.residentId,
        paymentDate: todayISO(),
        amount: num,
        paymentMethod: method,
        referenceNumber: reference.trim() || undefined,
        notes: 'Received via Quick Payment',
        idempotencyKey: `QP-${target!.residentId}-${Date.now()}`,
        allocations: buildAllocations(num),
      });
    },
    onSuccess: (data) => {
      setConfirmOpen(false);
      setReceipt({ ...data, mobile: target!.mobile });
      invalidatePayments();
      onSuccess?.(`Saved ${formatINR(data.amount)} from ${data.residentName}.`);
    },
    onError: (e) => {
      setConfirmOpen(false);
      setError(getErrorMessage(e));
    },
  });

  if (receipt) {
    const waMessage = `Hello ${receipt.residentName}, we received your payment of ${formatINR(receipt.amount)} by ${receipt.paymentMethod.replace('_', ' ')} on ${formatDisplayDate(receipt.paymentDate)}. Receipt No: ${receipt.receiptNumber}. Thank you!`;
    return (
      <Modal
        open={true}
        onClose={() => {
          setReceipt(null);
          onClose();
        }}
        title="Payment Saved — Receipt"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl bg-emerald-50 p-4 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
            <CheckCircle2 className="h-6 w-6 shrink-0" />
            <div>
              <div className="font-bold">Payment Received!</div>
              <div className="text-xs">Receipt #{receipt.receiptNumber}</div>
            </div>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Resident</span>
              <strong>{receipt.residentName}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Amount</span>
              <strong className="text-lg text-emerald-600">{formatINR(receipt.amount)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Paid By</span>
              <span>{receipt.paymentMethod.replace('_', ' ')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Date</span>
              <span>{formatDisplayDate(receipt.paymentDate)}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <a
              href={buildWhatsAppUrl(receipt.mobile || '', waMessage)}
              target="_blank"
              rel="noreferrer"
              className="btn-primary flex-1 bg-emerald-600 hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" /> Share on WhatsApp
            </a>
            <Button
              variant="secondary"
              onClick={() => {
                setReceipt(null);
                onClose();
              }}
            >
              Done
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <>
      <Modal open={target !== null} onClose={onClose} title="Received Money">
        {target && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              const num = Number(amount);
              if (!num || num <= 0 || num > target.amountDue) {
                setError(`Please enter an amount between ₹1 and ${formatINR(target.amountDue)}.`);
                return;
              }
              setConfirmOpen(true);
            }}
            className="space-y-4"
          >
            <div className="rounded-xl bg-slate-50 p-3.5 text-sm dark:bg-slate-800/60">
              <div className="font-semibold text-slate-900 dark:text-white">
                {target.residentName}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                Total Pending:{' '}
                <strong className="text-rose-600">{formatINR(target.amountDue)}</strong>
              </div>
            </div>

            {error && <Banner type="error" message={error} onClose={() => setError(null)} />}

            <Input
              label="Amount Received (₹)"
              required
              type="number"
              step="0.01"
              min="1"
              max={target.amountDue}
              placeholder="e.g., 10000"
              className="text-lg font-semibold"
              hint="Pre-filled with full balance. Change it for a partial payment."
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />

            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Paid By <span className="text-rose-500" aria-hidden="true">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PAYMENT_METHODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={method === m.id}
                    onClick={() => setMethod(m.id)}
                    className={`rounded-button border py-2.5 text-sm font-medium transition ${
                      method === m.id
                        ? 'border-brand-600 bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {m.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <Input
              label="Reference / UTR (optional)"
              placeholder="e.g., UPI Ref 432198"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />

            <Divider className="my-1" />

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" size="lg">
                Save Payment
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        danger={false}
        title="Confirm Payment"
        message={`Record ${formatINR(amount)} from ${target?.residentName} by ${method.replace('_', ' ')}?`}
        confirmLabel="Yes, Save Payment"
        loading={payMut.isPending}
        onConfirm={() => payMut.mutate()}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
