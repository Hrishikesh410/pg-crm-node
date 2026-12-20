import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Phone } from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { formatDisplayDate, formatINR, formatRelativeHint } from '@/utils';
import { Button, Card, LoadingState } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader } from '@/components/shared';
import { useLeavingSoon } from '../hooks/useStays';

export function LeavingSoonPage() {
  const navigate = useNavigate();
  const { data: items = [], isLoading, error, refetch } = useLeavingSoon();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leaving Soon"
        subtitle="Plan upcoming move-outs and final settlements"
        helpText="Residents who have given move-out notice, with their leaving date and estimated deposit refund after pending rent dues."
      />

      {isLoading && <LoadingState message="Loading residents leaving soon..." />}
      {error && <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />}
      {!isLoading && items.length === 0 && (
        <EmptyState
          title="Nobody is leaving soon"
          description="When a resident tells you they plan to leave, open their profile on the Residents page and tap Give Notice."
          action={
            <Button onClick={() => navigate('/residents')}>Open Residents</Button>
          }
        />
      )}

      {!isLoading && items.length > 0 && (
        <div className="space-y-3">
          {items.map((item: any) => (
            <Card
              key={item.stayId}
              className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-bold text-slate-900 dark:text-white">
                    {item.residentName}
                  </span>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    Leaving {formatDisplayDate(item.expectedMoveOutDate)} (
                    {formatRelativeHint(item.expectedMoveOutDate)})
                  </span>
                </div>
                <div className="text-sm text-slate-500">
                  {item.propertyName} • Room {item.roomNumber} / Bed {item.bedLabel}
                </div>
                <div className="text-xs text-slate-500">
                  Deposit Held: <strong>{formatINR(item.depositHeld)}</strong> • Pending Dues:{' '}
                  <strong className="text-rose-600">{formatINR(item.pendingDues)}</strong>
                </div>
              </div>

              <div className="flex w-full flex-col items-stretch gap-2 sm:w-auto sm:items-end">
                <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  Refund after dues: {formatINR(item.refundAfterDues)}
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`tel:${item.mobile}`}
                    className="btn-secondary flex-1 py-2 text-sm sm:flex-initial"
                  >
                    <Phone className="h-4 w-4" aria-hidden="true" /> Call
                  </a>
                  <Button
                    onClick={() => navigate(`/stays?checkoutStayId=${item.stayId}`)}
                    className="flex-1 sm:flex-initial"
                    leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
                  >
                    Move-out &amp; Settle
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
