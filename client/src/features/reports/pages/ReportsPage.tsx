import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { currentYearMonth } from '@/utils';
import { Button, Card, Input, LoadingState, Select } from '@/components/ui';
import { EmptyState, ErrorState, PageHeader } from '@/components/shared';
import { AnalyticsOverview } from '@/features/dashboard';
import { usePropertiesList } from '@/features/properties';
import { reportService } from '../services/reportService';
import { useReportData } from '../hooks/useReports';

const REPORTS = [
  { id: 'charts', label: 'Charts & Overview' },
  { id: 'rent-collection', label: 'Monthly Rent Collection' },
  { id: 'pending-rent', label: 'Pending Rent' },
  { id: 'occupancy', label: 'Occupancy' },
  { id: 'expenses', label: 'Monthly Expenses' },
  { id: 'payment-history', label: 'Resident Payment History' },
  { id: 'security-deposits', label: 'Security Deposit Summary' },
  { id: 'electricity', label: 'Electricity Billing' },
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'move-history', label: 'Move-In & Move-Out History' },
  { id: 'bookings', label: 'Bookings & Tokens' },
];

export function ReportsPage() {
  const [reportType, setReportType] = useState('charts');
  const [propertyId, setPropertyId] = useState('');
  const [month, setMonth] = useState(currentYearMonth());

  const { data: properties = [] } = usePropertiesList();
  const { data: rows = [], isLoading, error, refetch } = useReportData(
    reportType,
    propertyId,
    month
  );

  const downloadCsv = () => {
    window.location.href = reportService.buildCsvDownloadUrl(reportType, { propertyId, month });
  };

  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & CSV Export"
        subtitle="Audit-ready operational & financial exports"
        actions={
          <Button
            onClick={downloadCsv}
            disabled={rows.length === 0}
            leftIcon={<Download className="h-4 w-4" />}
          >
            Export CSV
          </Button>
        }
      />

      <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
        {REPORTS.map((r) => (
          <Button
            key={r.id}
            size="sm"
            variant={reportType === r.id ? 'primary' : 'secondary'}
            onClick={() => setReportType(r.id)}
            className="shrink-0 whitespace-nowrap"
          >
            {r.label}
          </Button>
        ))}
      </div>

      {reportType === 'charts' ? (
        <AnalyticsOverview />
      ) : (
        <>
          <Card padding="sm" className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap">
            <Select
              aria-label="Filter report by property"
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
              placeholderOption="All Properties"
              options={properties.map((p: any) => ({ value: p.id, label: p.name }))}
              containerClassName="w-full sm:w-auto"
            />
            <Input
              type="month"
              aria-label="Filter report by month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              containerClassName="w-full sm:w-auto"
            />
          </Card>

          {isLoading && <LoadingState message="Generating report..." />}
          {error && <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />}
          {!isLoading && rows.length === 0 && (
            <EmptyState
              title="No records for selected filters"
              description="Try another month or property."
            />
          )}

          {!isLoading && rows.length > 0 && (
            <>
              {/* Desktop & Tablet Table */}
              <div className="card hidden overflow-x-auto md:block">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                    <tr>
                      {headers.map((h) => (
                        <th key={h} className="whitespace-nowrap px-4 py-3">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {rows.map((row: any, idx: number) => (
                      <tr key={idx}>
                        {headers.map((h) => (
                          <td key={h} className="whitespace-nowrap px-4 py-2.5">
                            {String(row[h] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Key-Value Cards */}
              <div className="space-y-3 md:hidden">
                {rows.map((row: any, idx: number) => (
                  <div key={idx} className="card divide-y divide-slate-100 p-4 text-xs dark:divide-slate-800">
                    {headers.map((h) => (
                      <div key={h} className="flex items-start justify-between gap-3 py-1.5 first:pt-0 last:pb-0">
                        <span className="shrink-0 font-medium text-slate-500 dark:text-slate-400">
                          {h}
                        </span>
                        <span className="break-words text-right font-semibold text-slate-900 dark:text-white">
                          {String(row[h] ?? '—')}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
