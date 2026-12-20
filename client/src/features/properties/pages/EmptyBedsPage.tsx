import React from 'react';
import { useNavigate } from 'react-router-dom';
import { BedDouble, CalendarPlus } from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { formatINR } from '@/utils';
import { Button, Card, LoadingState } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader } from '@/components/shared';
import { useEmptyBeds } from '../hooks/useProperties';

export function EmptyBedsPage() {
  const navigate = useNavigate();
  const { data, isLoading, error, refetch } = useEmptyBeds();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Empty Beds"
        subtitle="Available beds ready for new residents"
        helpText="Every available bed across your properties and how many days it has been empty. Tap Book this bed to reserve it right away."
        actions={
          data && (
            <div className="rounded-xl bg-amber-50 px-4 py-2.5 text-right dark:bg-amber-950/40">
              <div className="text-xs font-medium text-amber-800 dark:text-amber-300">
                Estimated Rent Lost This Month
              </div>
              <div className="text-xl font-extrabold text-amber-800 dark:text-amber-200">
                {formatINR(data.totalLostThisMonth)} lost this month
              </div>
            </div>
          )
        }
      />

      {isLoading && <LoadingState message="Finding empty beds..." />}
      {error && <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />}
      {data && data.beds.length === 0 && (
        <EmptyState
          title="No empty beds!"
          description="Every bed is currently occupied or reserved. You can add more rooms under More → Properties & Beds setup."
          action={
            <Button onClick={() => navigate('/properties')}>Open Properties Setup</Button>
          }
        />
      )}

      {data && data.beds.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {data.beds.map((b: any) => (
            <Card key={b.bedId} padding="md" className="flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <div className="rounded-lg bg-emerald-100 p-2 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <BedDouble className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-base font-bold text-slate-900 dark:text-white">
                        Bed {b.bedLabel}
                      </div>
                      <div className="text-xs text-slate-500">
                        {b.propertyName} • Room {b.roomNumber}
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    Empty for {b.emptyDays} {b.emptyDays === 1 ? 'day' : 'days'}
                  </span>
                </div>
                <div className="mt-4 flex items-baseline justify-between text-sm">
                  <span className="text-slate-500">Monthly Rent</span>
                  <span className="text-lg font-bold text-brand-700 dark:text-brand-400">
                    {formatINR(b.monthlyRent)}
                  </span>
                </div>
              </div>
              <Button
                fullWidth
                onClick={() => navigate(`/bookings?new=1&bedId=${b.bedId}`)}
                leftIcon={<CalendarPlus className="h-4 w-4" aria-hidden="true" />}
              >
                Book this bed
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
