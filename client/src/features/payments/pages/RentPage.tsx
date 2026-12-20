import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { FilePlus2, CreditCard, RotateCcw, Ban, Eye } from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { currentYearMonth, formatINR, todayISO } from '@/utils';
import { INVOICE_STATUSES } from '@/constants';
import { Badge, Banner, Button, Card, Input, LoadingState, Select } from '@/components/ui';
import { ConfirmDialog, EmptyState, ErrorState, PageHeader } from '@/components/shared';
import { usePropertiesList } from '@/features/properties';
import { paymentService } from '../services/paymentService';
import {
  useInvalidatePayments,
  useInvoicePreview,
  useInvoicesList,
  usePaymentsList,
} from '../hooks/usePayments';
import { GenerateInvoicesModal } from '../components/GenerateInvoicesModal';
import {
  RecordPaymentModal,
  type RecordPaymentFormState,
} from '../components/RecordPaymentModal';
import { PaymentReceiptModal } from '../components/PaymentReceiptModal';

export function RentPage() {
  const invalidate = useInvalidatePayments();
  const [tab, setTab] = useState<'invoices' | 'payments'>('invoices');
  const [month, setMonth] = useState(currentYearMonth());
  const [propertyId, setPropertyId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [genOpen, setGenOpen] = useState(false);
  const [genMonth, setGenMonth] = useState(currentYearMonth());
  const [genPropId, setGenPropId] = useState('');

  const [payInvoice, setPayInvoice] = useState<any>(null);
  const [payForm, setPayForm] = useState<RecordPaymentFormState>({
    amount: '',
    paymentDate: todayISO(),
    paymentMethod: 'UPI',
    referenceNumber: '',
    notes: '',
  });

  const [voidTarget, setVoidTarget] = useState<any>(null);
  const [voidReason, setVoidReason] = useState('');

  const [reverseTarget, setReverseTarget] = useState<any>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [receiptModal, setReceiptModal] = useState<any>(null);

  const { data: properties = [] } = usePropertiesList();
  const {
    data: invoices = [],
    isLoading: invLoading,
    error: invError,
    refetch: refetchInv,
  } = useInvoicesList(propertyId, month, statusFilter);
  const { data: payments = [], isLoading: payLoading } = usePaymentsList();
  const { data: preview = [], isLoading: previewLoading } = useInvoicePreview(
    genMonth,
    genPropId,
    genOpen
  );

  const generateMutation = useMutation({
    mutationFn: () =>
      paymentService.generateInvoices({
        billingMonth: genMonth,
        propertyId: genPropId ? Number(genPropId) : null,
        draft: false,
      }),
    onSuccess: (data) => {
      invalidate();
      setGenOpen(false);
      setBanner({
        type: 'success',
        msg: `Generated ${data.length} monthly invoice(s) for ${genMonth}.`,
      });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const payMutation = useMutation({
    mutationFn: () =>
      paymentService.recordPayment({
        residentId: payInvoice.residentId,
        paymentDate: payForm.paymentDate,
        amount: Number(payForm.amount),
        paymentMethod: payForm.paymentMethod,
        referenceNumber: payForm.referenceNumber || undefined,
        notes: payForm.notes || undefined,
        idempotencyKey: `PAY-${payInvoice.id}-${Date.now()}`,
        allocations: [{ invoiceId: payInvoice.id, amount: Number(payForm.amount) }],
      }),
    onSuccess: (data) => {
      invalidate();
      setPayInvoice(null);
      setReceiptModal(data);
      setBanner({ type: 'success', msg: `Payment recorded (${data.receiptNumber}).` });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const voidMutation = useMutation({
    mutationFn: () => paymentService.voidInvoice(voidTarget.id, voidReason),
    onSuccess: () => {
      invalidate();
      setVoidTarget(null);
      setVoidReason('');
      setBanner({ type: 'success', msg: 'Invoice voided.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  const reverseMutation = useMutation({
    mutationFn: () => paymentService.reversePayment(reverseTarget.id, reverseReason),
    onSuccess: () => {
      invalidate();
      setReverseTarget(null);
      setReverseReason('');
      setBanner({ type: 'success', msg: 'Payment reversed and invoice balance restored.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rent Invoices & Payments"
        subtitle="Preview & generate monthly rent, record partial/full payments & reversals"
        actions={
          <Button
            onClick={() => setGenOpen(true)}
            leftIcon={<FilePlus2 className="h-4 w-4" aria-hidden="true" />}
          >
            Generate Monthly Invoices
          </Button>
        }
      />

      {banner && <Banner type={banner.type} message={banner.msg} onClose={() => setBanner(null)} />}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={tab === 'invoices' ? 'primary' : 'secondary'}
            onClick={() => setTab('invoices')}
            className="flex-1 sm:flex-initial"
          >
            Invoices ({invoices.length})
          </Button>
          <Button
            size="sm"
            variant={tab === 'payments' ? 'primary' : 'secondary'}
            onClick={() => setTab('payments')}
            className="flex-1 sm:flex-initial"
          >
            Payment History ({payments.length})
          </Button>
        </div>

        {tab === 'invoices' && (
          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
            <Select
              aria-label="Filter invoices by property"
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
              placeholderOption="All Properties"
              options={properties.map((p: any) => ({ value: p.id, label: p.name }))}
              containerClassName="w-full sm:w-auto"
            />
            <Input
              type="month"
              aria-label="Filter invoices by month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              containerClassName="w-full sm:w-auto"
            />
            <Select
              aria-label="Filter invoices by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              placeholderOption="All Statuses"
              options={INVOICE_STATUSES.map((s) => ({ value: s, label: s.replace(/_/g, ' ') }))}
              containerClassName="w-full sm:w-auto"
            />
          </div>
        )}
      </div>

      {tab === 'invoices' && (
        <>
          {invLoading && <LoadingState message="Loading invoices..." />}
          {invError && <ErrorState message={getErrorMessage(invError)} onRetry={() => refetchInv()} />}
          {!invLoading && invoices.length === 0 && (
            <EmptyState
              title="No invoices found"
              description="Generate monthly invoices for active residents or adjust your filters."
            />
          )}
          {!invLoading && invoices.length > 0 && (
            <>
              {/* Desktop & Tablet Table */}
              <Card padding="none" className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                    <tr>
                      <th className="px-4 py-3">Invoice</th>
                      <th className="px-4 py-3">Resident</th>
                      <th className="px-4 py-3 text-right">Rent + Elec</th>
                      <th className="px-4 py-3 text-right">Paid</th>
                      <th className="px-4 py-3 text-right">Balance Due</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {invoices.map((inv: any) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs font-semibold">{inv.invoiceNumber}</div>
                          <div className="text-xs text-slate-500">
                            {inv.billingMonth} {inv.prorated ? `(Prorated ${inv.proratedDays}d)` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium">{inv.residentName}</div>
                          <div className="text-xs text-slate-500">{inv.propertyName}</div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="font-semibold">{formatINR(inv.totalAmount)}</div>
                          <div className="text-[11px] text-slate-500">
                            R: {formatINR(inv.rentAmount)} | E: {formatINR(inv.electricityAmount)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-emerald-600">
                          {formatINR(inv.paidAmount)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-rose-600">
                          {formatINR(inv.balanceDue)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge status={inv.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            {Number(inv.balanceDue) > 0 && inv.status !== 'VOID' && (
                              <Button
                                size="xs"
                                onClick={() => {
                                  setPayInvoice(inv);
                                  setPayForm({
                                    amount: String(inv.balanceDue),
                                    paymentDate: todayISO(),
                                    paymentMethod: 'UPI',
                                    referenceNumber: '',
                                    notes: '',
                                  });
                                }}
                                leftIcon={<CreditCard className="h-3.5 w-3.5" aria-hidden="true" />}
                              >
                                Pay
                              </Button>
                            )}
                            {Number(inv.paidAmount) === 0 && inv.status !== 'VOID' && (
                              <Button
                                size="xs"
                                variant="secondary"
                                onClick={() => setVoidTarget(inv)}
                                className="text-rose-600"
                                title="Void invoice"
                                aria-label={`Void invoice ${inv.invoiceNumber}`}
                              >
                                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>

              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {invoices.map((inv: any) => (
                  <Card key={inv.id} padding="sm" className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-semibold text-brand-700 dark:text-brand-400">
                          {inv.invoiceNumber}
                        </div>
                        <div className="truncate font-semibold text-slate-900 dark:text-white">
                          {inv.residentName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {inv.propertyName} • {inv.billingMonth}
                          {inv.prorated ? ` (Prorated ${inv.proratedDays}d)` : ''}
                        </div>
                      </div>
                      <Badge status={inv.status} />
                    </div>
                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs dark:bg-slate-800/60">
                      <div>
                        <div className="text-[11px] text-slate-500">Total</div>
                        <div className="font-semibold">{formatINR(inv.totalAmount)}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Paid</div>
                        <div className="font-medium text-emerald-600">{formatINR(inv.paidAmount)}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500">Balance</div>
                        <div className="font-bold text-rose-600">{formatINR(inv.balanceDue)}</div>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Rent: {formatINR(inv.rentAmount)} • Electricity: {formatINR(inv.electricityAmount)}
                    </div>
                    {((Number(inv.balanceDue) > 0 && inv.status !== 'VOID') ||
                      (Number(inv.paidAmount) === 0 && inv.status !== 'VOID')) && (
                      <div className="flex gap-2 pt-1">
                        {Number(inv.balanceDue) > 0 && inv.status !== 'VOID' && (
                          <Button
                            size="xs"
                            onClick={() => {
                              setPayInvoice(inv);
                              setPayForm({
                                amount: String(inv.balanceDue),
                                paymentDate: todayISO(),
                                paymentMethod: 'UPI',
                                referenceNumber: '',
                                notes: '',
                              });
                            }}
                            className="flex-1"
                            leftIcon={<CreditCard className="h-3.5 w-3.5" aria-hidden="true" />}
                          >
                            Record Payment
                          </Button>
                        )}
                        {Number(inv.paidAmount) === 0 && inv.status !== 'VOID' && (
                          <Button
                            size="xs"
                            variant="secondary"
                            onClick={() => setVoidTarget(inv)}
                            className="text-rose-600"
                            leftIcon={<Ban className="h-3.5 w-3.5" aria-hidden="true" />}
                          >
                            Void
                          </Button>
                        )}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {tab === 'payments' && (
        <>
          {payLoading && <LoadingState message="Loading payments..." />}
          {!payLoading && payments.length === 0 && (
            <EmptyState
              title="No payments recorded"
              description="Record a payment from the Invoices tab."
            />
          )}
          {!payLoading && payments.length > 0 && (
            <>
              {/* Desktop & Tablet Table */}
              <Card padding="none" className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                    <tr>
                      <th className="px-4 py-3">Receipt</th>
                      <th className="px-4 py-3">Resident</th>
                      <th className="px-4 py-3">Date &amp; Method</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {payments.map((p: any) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold">
                          {p.receiptNumber}
                        </td>
                        <td className="px-4 py-3 font-medium">{p.residentName}</td>
                        <td className="px-4 py-3 text-xs">
                          {p.paymentDate} • {p.paymentMethod.replace('_', ' ')}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-bold ${
                            p.reversal ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {formatINR(p.amount)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            status={p.reversal ? 'REVERSED' : p.status}
                            label={p.reversal ? 'REVERSAL' : p.status}
                          />
                          {p.reversalReason && (
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {p.reversalReason}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            <Button
                              size="xs"
                              variant="secondary"
                              onClick={() => setReceiptModal(p)}
                              aria-label={`View receipt ${p.receiptNumber}`}
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            {!p.reversal && p.status === 'COMPLETED' && (
                              <Button
                                size="xs"
                                variant="secondary"
                                onClick={() => setReverseTarget(p)}
                                className="text-rose-600"
                                leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                              >
                                Reverse
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>

              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {payments.map((p: any) => (
                  <Card key={p.id} padding="sm" className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-semibold text-brand-700 dark:text-brand-400">
                          {p.receiptNumber}
                        </div>
                        <div className="truncate font-semibold text-slate-900 dark:text-white">
                          {p.residentName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {p.paymentDate} • {p.paymentMethod.replace('_', ' ')}
                        </div>
                      </div>
                      <Badge
                        status={p.reversal ? 'REVERSED' : p.status}
                        label={p.reversal ? 'REVERSAL' : p.status}
                      />
                    </div>
                    <div
                      className={`text-lg font-bold ${
                        p.reversal ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      {formatINR(p.amount)}
                    </div>
                    {p.reversalReason && (
                      <div className="text-xs text-slate-500">{p.reversalReason}</div>
                    )}
                    <div className="flex gap-2 pt-1">
                      <Button
                        size="xs"
                        variant="secondary"
                        onClick={() => setReceiptModal(p)}
                        className="flex-1"
                        leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        Receipt
                      </Button>
                      {!p.reversal && p.status === 'COMPLETED' && (
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() => setReverseTarget(p)}
                          className="text-rose-600"
                          leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                        >
                          Reverse
                        </Button>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            </>
          )}
        </>
      )}

      <GenerateInvoicesModal
        open={genOpen}
        genMonth={genMonth}
        genPropId={genPropId}
        properties={properties}
        preview={preview}
        previewLoading={previewLoading}
        isGenerating={generateMutation.isPending}
        onMonthChange={setGenMonth}
        onPropertyChange={setGenPropId}
        onGenerate={() => generateMutation.mutate()}
        onClose={() => setGenOpen(false)}
      />

      <RecordPaymentModal
        invoice={payInvoice}
        form={payForm}
        isPending={payMutation.isPending}
        onChange={setPayForm}
        onSubmit={() => payMutation.mutate()}
        onClose={() => setPayInvoice(null)}
      />

      <ConfirmDialog
        open={voidTarget !== null}
        title="Void Invoice"
        message={`Are you sure you want to void invoice ${voidTarget?.invoiceNumber}? This action cannot be undone.`}
        confirmLabel="Void Invoice"
        loading={voidMutation.isPending}
        onConfirm={() => voidMutation.mutate()}
        onCancel={() => {
          setVoidTarget(null);
          setVoidReason('');
        }}
      >
        <Input
          required
          aria-label="Mandatory reason for voiding"
          placeholder="Mandatory reason for voiding..."
          value={voidReason}
          onChange={(e) => setVoidReason(e.target.value)}
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={reverseTarget !== null}
        title="Reverse Payment"
        message={`Reversing ${reverseTarget?.receiptNumber} (${formatINR(reverseTarget?.amount)}) will create an immutable reversal entry and restore the invoice balance.`}
        confirmLabel="Confirm Reversal"
        loading={reverseMutation.isPending}
        onConfirm={() => reverseMutation.mutate()}
        onCancel={() => {
          setReverseTarget(null);
          setReverseReason('');
        }}
      >
        <Input
          required
          aria-label="Mandatory reason for reversal"
          placeholder="Mandatory reason for reversal..."
          value={reverseReason}
          onChange={(e) => setReverseReason(e.target.value)}
        />
      </ConfirmDialog>

      <PaymentReceiptModal receipt={receiptModal} onClose={() => setReceiptModal(null)} />
    </div>
  );
}
