import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IndianRupee,
  BedDouble,
  CalendarClock,
  PlusCircle,
  Users,
  Search,
} from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { formatINR } from '@/utils';
import { Badge, LoadingState } from '@/components/ui';
import { ErrorState, PageHeader, SearchBar } from '@/components/shared';
import { useAppConfig } from '@/contexts';
import { useHomeSummary, useOperationsSearch } from '../hooks/useDashboard';
import { HomeTile } from '../components/HomeTile';

export function HomePage() {
  const navigate = useNavigate();
  const { isFeatureEnabled } = useAppConfig();
  const [searchQuery, setSearchQuery] = useState('');

  const { data, isLoading, error, refetch } = useHomeSummary();
  const { data: searchResults = [] } = useOperationsSearch('ops-search-home', searchQuery);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Home"
        subtitle="Everything you need for daily PG management"
        helpText="Your daily summary in 6 simple buttons. Tap any box to see who owes rent, empty beds, or who is leaving soon."
      />

      {/* Big Search Box */}
      <div className="relative">
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search resident by name, mobile number, room, or bed..."
          className="w-full"
          iconClassName="h-5 w-5"
          inputClassName="py-3.5 pl-11 text-base"
        />
        {searchQuery.trim().length >= 2 && (
          <div className="card absolute left-0 right-0 top-14 z-30 max-h-80 overflow-y-auto p-2 shadow-xl">
            {searchResults.length === 0 ? (
              <div className="p-4 text-center text-sm text-slate-500">
                No person found matching "{searchQuery}".
              </div>
            ) : (
              searchResults.map((r: any) => (
                <button
                  key={r.residentId}
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    navigate(`/residents?openId=${r.residentId}`);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {r.residentName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {r.mobile}{' '}
                      {r.bedLabel ? `• Room ${r.roomNumber} / ${r.bedLabel}` : '• No active bed'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className={`text-sm font-bold ${
                        Number(r.outstandingDues) > 0 ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      {Number(r.outstandingDues) > 0
                        ? `Due ${formatINR(r.outstandingDues)}`
                        : 'Paid'}
                    </div>
                    <Badge status={r.status} />
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {isLoading && <LoadingState message="Loading today's numbers..." />}
      {error && <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />}

      {data && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {isFeatureEnabled('payments') && (
            <HomeTile
              icon={IndianRupee}
              title="Who has not paid"
              count={`${data.unpaidCount} people`}
              sub={`Total due: ${formatINR(data.unpaidTotal)}`}
              tone="rose"
              onClick={() => navigate('/unpaid')}
            />
          )}
          {isFeatureEnabled('properties') && (
            <HomeTile
              icon={BedDouble}
              title="Empty beds"
              count={`${data.emptyBedsCount} beds`}
              sub={
                Number(data.emptyBedsLostThisMonth) > 0
                  ? `${formatINR(data.emptyBedsLostThisMonth)} lost this month`
                  : 'All beds earning'
              }
              tone="emerald"
              onClick={() => navigate('/empty-beds')}
            />
          )}
          {isFeatureEnabled('stays') && (
            <HomeTile
              icon={CalendarClock}
              title="Leaving soon"
              count={`${data.leavingSoonCount} people`}
              sub="Residents who gave notice"
              tone="amber"
              onClick={() => navigate('/leaving-soon')}
            />
          )}
          {isFeatureEnabled('bookings') && (
            <HomeTile
              icon={PlusCircle}
              title="New booking"
              count={`${data.activeBookingsCount} active`}
              sub="Tap to book an empty bed quickly"
              tone="brand"
              onClick={() => navigate('/bookings?new=1')}
            />
          )}
          {isFeatureEnabled('residents') && (
            <HomeTile
              icon={Users}
              title="Residents"
              count={`${data.residentsCount} total`}
              sub="Profiles, KYC checklist & change room"
              tone="sky"
              onClick={() => navigate('/residents')}
            />
          )}
          <HomeTile
            icon={Search}
            title="Search"
            count="Find anyone"
            sub="Search by name, mobile, room or bed"
            tone="slate"
            onClick={() =>
              document
                .querySelector<HTMLInputElement>('input[placeholder*="Search resident"]')
                ?.focus()
            }
          />
        </div>
      )}
    </div>
  );
}
