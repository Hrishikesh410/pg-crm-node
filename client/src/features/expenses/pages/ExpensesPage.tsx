import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { currentYearMonth, formatINR, todayISO } from '@/utils';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@/constants';
import { Badge, Banner, Button, Card, Input, LoadingState, Modal, Select, Textarea } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader } from '@/components/shared';
import { usePropertiesList } from '@/features/properties';
import { expenseService } from '../services/expenseService';
import { useExpensesList, useInvalidateExpenses } from '../hooks/useExpenses';

export function ExpensesPage() {
  const invalidate = useInvalidateExpenses();
  const [propertyId, setPropertyId] = useState('');
  const [category, setCategory] = useState('');
  const [month, setMonth] = useState(currentYearMonth());
  const [modalOpen, setModalOpen] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [form, setForm] = useState({
    propertyId: '',
    category: 'REPAIRS',
    description: '',
    amount: '',
    expenseDate: todayISO(),
    paymentMethod: 'UPI',
    notes: '',
  });

  const { data: properties = [] } = usePropertiesList();
  const { data, isLoading, error, refetch } = useExpensesList(propertyId, category, month);

  const createMutation = useMutation({
    mutationFn: () =>
      expenseService.create({
        ...form,
        propertyId: Number(form.propertyId),
        amount: Number(form.amount),
      }),
    onSuccess: () => {
      invalidate();
      setModalOpen(false);
      setBanner({ type: 'success', msg: 'Expense recorded.' });
    },
    onError: (e) => setBanner({ type: 'error', msg: getErrorMessage(e) }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expenses"
        subtitle="Property-wise operating expenses & category summaries"
        actions={
          <Button
            onClick={() => setModalOpen(true)}
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          >
            Add Expense
          </Button>
        }
      />

      {banner && <Banner type={banner.type} message={banner.msg} onClose={() => setBanner(null)} />}

      <Card
        padding="sm"
        className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
      >
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          <Select
            aria-label="Filter by property"
            value={propertyId}
            onChange={(e) => setPropertyId(e.target.value)}
            placeholderOption="All Properties"
            options={properties.map((p: any) => ({ value: p.id, label: p.name }))}
            containerClassName="w-full sm:w-auto"
          />
          <Select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholderOption="All Categories"
            options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c.replace('_', ' ') }))}
            containerClassName="w-full sm:w-auto"
          />
          <Input
            type="month"
            aria-label="Filter by month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            containerClassName="w-full sm:w-auto"
          />
        </div>
        {data && (
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            Total: {formatINR(data.totalAmount)}
          </div>
        )}
      </Card>

      {isLoading && <LoadingState message="Loading expenses..." />}
      {error && <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />}
      {data && data.expenses.length === 0 && (
        <EmptyState
          title="No expenses recorded"
          description="Record property expenses to track profitability."
        />
      )}

      {data && data.expenses.length > 0 && (
        <>
          {/* Desktop & Tablet Table */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Property</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.expenses.map((e: any) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3 text-xs">{e.expenseDate}</td>
                    <td className="px-4 py-3 font-medium">{e.propertyName}</td>
                    <td className="px-4 py-3">
                      <Badge status="ISSUED" label={e.category} />
                    </td>
                    <td className="px-4 py-3">{e.description}</td>
                    <td className="px-4 py-3 text-xs">{e.paymentMethod}</td>
                    <td className="px-4 py-3 text-right font-bold">{formatINR(e.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {data.expenses.map((e: any) => (
              <div key={e.id} className="card space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-900 dark:text-white">
                      {e.description}
                    </div>
                    <div className="text-xs text-slate-500">
                      {e.propertyName} • {e.expenseDate}
                    </div>
                  </div>
                  <Badge status="ISSUED" label={e.category} />
                </div>
                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="text-slate-500">{e.paymentMethod}</span>
                  <span className="text-base font-bold text-slate-900 dark:text-white">
                    {formatINR(e.amount)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Property Expense">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          <Select
            label="Property"
            required
            placeholderOption="Select Property"
            value={form.propertyId}
            onChange={(e) => setForm({ ...form, propertyId: e.target.value })}
            options={properties.map((p: any) => ({ value: p.id, label: p.name }))}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c.replace('_', ' ') }))}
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
          </div>
          <Input
            label="Description"
            required
            placeholder="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Expense Date"
              type="date"
              value={form.expenseDate}
              onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
            />
            <Select
              label="Payment Method"
              value={form.paymentMethod}
              onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
              options={PAYMENT_METHODS.map((m) => ({ value: m.id, label: m.label }))}
            />
          </div>
          <Textarea
            label="Notes"
            rows={2}
            placeholder="Notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createMutation.isPending}>
              Save Expense
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
