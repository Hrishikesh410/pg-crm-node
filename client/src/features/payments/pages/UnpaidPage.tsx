import React, { useState } from 'react';
import { Phone, MessageCircle, IndianRupee } from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { buildWhatsAppUrl, formatDisplayDate, formatINR } from '@/utils';
import { Banner, Button, Card, LoadingState } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader } from '@/components/shared';
import { useUnpaidList } from '../hooks/usePayments';
import { QuickPaymentModal, type QuickPayTarget } from '../components/QuickPaymentModal';

const BUCKETS = [
  { id: 'ALL', label: 'All' },
  { id: 'UP_TO_7', label: 'Up to 7 days' },
  { id: 'DAYS_8_30', label: '8 to 30 days' },
  { id: 'OVER_30', label: 'More than 30 days' },
];

export function UnpaidPage() {
  const [bucket, setBucket] = useState('ALL');
  const [payTarget, setPayTarget] = useState<QuickPayTarget | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useUnpaidList(bucket);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Who has not paid"
        subtitle="Sorted by most days late"
        helpText="Shows everyone who still owes rent, with the most overdue person at the top. Tap Received Money to record payment or remind them on WhatsApp."
        actions={
          data && (
            <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-right dark:bg-rose-950/40">
              <div className="text-xs font-medium text-rose-700 dark:text-rose-300">
                Total Pending
              </div>
              <div className="text-xl font-extrabold text-rose-700 dark:text-rose-200">
                {formatINR(data.totalAmountDue)}
              </div>
            </div>
          )
        }
      />

      {banner && <Banner type="success" message={banner} onClose={() => setBanner(null)} />}

      <div className="flex flex-wrap gap-2">
        {BUCKETS.map((b) => (
          <Button
            key={b.id}
            size="sm"
            variant={bucket === b.id ? 'primary' : 'secondary'}
            onClick={() => setBucket(b.id)}
          >
            {b.label}
          </Button>
        ))}
      </div>

      {isLoading && <LoadingState message="Checking unpaid rent..." />}
      {error && <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />}
      {data && data.items.length === 0 && (
        <EmptyState
          title="Everyone has paid!"
          description="There are no pending rent dues in this filter. Great job!"
        />
      )}

      {data && data.items.length > 0 && (
        <div className="space-y-3">
          {data.items.map((item: any) => {
            const reminderText = `Hello ${item.residentName}, friendly reminder that your PG rent of ${formatINR(item.amountDue)} (due ${formatDisplayDate(item.earliestDueDate)}) is pending. Please pay at the earliest. Thank you!`;
            return (
              <Card
                key={item.residentId}
                className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-bold text-slate-900 dark:text-white">
                      {item.residentName}
                    </span>
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                      {item.daysLate === 0 ? 'Due today' : `${item.daysLate} days late`}
                    </span>
                  </div>
                  <div className="text-sm text-slate-500 dark:text-slate-400">
                    {item.propertyName} • Room {item.roomNumber} / Bed {item.bedLabel}
                  </div>
                  <div className="text-xs text-slate-400">
                    Earliest due date: {formatDisplayDate(item.earliestDueDate)}
                  </div>
                </div>

                <div className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:items-end">
                  <div className="text-xl font-extrabold text-rose-600 sm:text-2xl">
                    {formatINR(item.amountDue)}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={() => setPayTarget(item)}
                      className="flex-1 sm:flex-initial"
                      leftIcon={<IndianRupee className="h-4 w-4" aria-hidden="true" />}
                    >
                      Received Money
                    </Button>
                    <a
                      href={`tel:${item.mobile}`}
                      className="btn-secondary flex-1 py-2 text-sm sm:flex-initial"
                      title={`Call ${item.mobile}`}
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" /> Call
                    </a>
                    <a
                      href={buildWhatsAppUrl(item.mobile, reminderText)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary w-full border-emerald-300 py-2 text-sm text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 sm:w-auto"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" /> Remind on WhatsApp
                    </a>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <QuickPaymentModal
        target={payTarget}
        onClose={() => setPayTarget(null)}
        onSuccess={(msg) => setBanner(msg)}
      />
    </div>
  );
}
