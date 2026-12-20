import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  Building2,
  BedDouble,
  IndianRupee,
  AlertTriangle,
  ShieldCheck,
  Wallet,
  CalendarCheck,
  Clock,
  Coins,
  UserX,
} from 'lucide-react';
import { getErrorMessage } from '@/services/api';
import { currentYearMonth, formatINR } from '@/utils';
import { Input, LoadingState, Select } from '@/components/ui';
import { ErrorState } from '@/components/shared';
import { useAppConfig } from '@/contexts';
import { usePropertiesList } from '@/features/properties';
import { useDashboardMetrics } from '../hooks/useDashboard';
import { KpiCard } from './KpiCard';

export function AnalyticsOverview() {
  const { config } = useAppConfig();
  const [propertyId, setPropertyId] = useState<string>('');
  const [month, setMonth] = useState<string>(currentYearMonth());

  const { data: properties = [] } = usePropertiesList();
  const { data, isLoading, error, refetch } = useDashboardMetrics(propertyId, month);

  const primaryColor = config.branding.primaryColor;
  const pieColors = config.branding.chartColors.length
    ? config.branding.chartColors
    : [primaryColor, '#0284c7', '#f59e0b', '#6366f1'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">Dashboard</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
            Live property occupancy, rent collections, expenses &amp; operations
          </p>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          <Select
            aria-label="Filter by property"
            value={propertyId}
            onChange={(e) => setPropertyId(e.target.value)}
            placeholderOption="All Properties"
            options={properties.map((p: any) => ({ value: p.id, label: p.name }))}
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
      </div>

      {isLoading && <LoadingState message="Loading live metrics..." />}
      {error && <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />}

      {data && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            <KpiCard
              icon={Building2}
              label="Properties & Beds"
              value={`${data.totalBeds} Beds`}
              sub={`${data.totalProperties} properties • ${data.occupancyPercentage}% occupied`}
              color="brand"
            />
            <KpiCard
              icon={BedDouble}
              label="Bed Breakdown"
              value={`${data.occupiedBeds} Occupied`}
              sub={`${data.vacantBeds} vacant • ${data.reservedBeds ?? 0} reserved • ${data.blockedBeds} blocked`}
              color="sky"
            />
            <KpiCard
              icon={IndianRupee}
              label="Rent Collected"
              value={formatINR(data.rentCollected)}
              sub={`Billed: ${formatINR(data.rentBilled)}`}
              color="emerald"
            />
            <KpiCard
              icon={AlertTriangle}
              label="Pending Rent"
              value={formatINR(data.pendingRent)}
              sub={`${data.openComplaints} open maintenance tickets`}
              color="rose"
            />
            <KpiCard
              icon={ShieldCheck}
              label="Security Deposits Held"
              value={formatINR(data.securityDepositsHeld)}
              sub="Active stays held balance"
              color="indigo"
            />
            <KpiCard
              icon={Wallet}
              label="Monthly Expenses"
              value={formatINR(data.monthlyExpenses)}
              sub={`For ${data.month}`}
              color="amber"
            />
            <KpiCard
              icon={CalendarCheck}
              label="Arriving Today"
              value={`${data.arrivingToday ?? 0}`}
              sub="Scheduled booking check-ins today"
              color="brand"
            />
            <KpiCard
              icon={UserX}
              label="Overdue Arrivals"
              value={`${data.overdueArrivals ?? 0}`}
              sub="Bookings past expected move-in"
              color="rose"
            />
            <KpiCard
              icon={Clock}
              label="Holds Expiring (48h)"
              value={`${data.holdsExpiring ?? 0}`}
              sub="Unconfirmed holds nearing expiry"
              color="amber"
            />
            <KpiCard
              icon={Coins}
              label="Token Held"
              value={formatINR(data.tokenHeld ?? 0)}
              sub="Active booking advance tokens"
              color="indigo"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
            <div className="card p-4 sm:p-5">
              <h3 className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-200">
                Monthly Rent Billed vs Collected (₹)
              </h3>
              <div className="h-56 sm:h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" fontSize={11} />
                    <YAxis fontSize={11} width={45} />
                    <Tooltip formatter={(v: any) => formatINR(v)} />
                    <Legend />
                    <Bar dataKey="billed" name="Billed" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                    <Bar
                      dataKey="collected"
                      name="Collected"
                      fill={primaryColor}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card p-4 sm:p-5">
              <h3 className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-200">
                Monthly Expenses Trend (₹)
              </h3>
              <div className="h-56 sm:h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" fontSize={11} />
                    <YAxis fontSize={11} width={45} />
                    <Tooltip formatter={(v: any) => formatINR(v)} />
                    <Bar dataKey="expenses" name="Expenses" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card p-4 sm:p-5">
              <h3 className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-200">
                Occupancy Trend (%)
              </h3>
              <div className="h-56 sm:h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.monthlySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" fontSize={11} />
                    <YAxis domain={[0, 100]} fontSize={11} width={38} />
                    <Tooltip formatter={(v: any) => `${v}%`} />
                    <Line
                      type="monotone"
                      dataKey="occupancyPct"
                      name="Occupancy %"
                      stroke={primaryColor}
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card p-4 sm:p-5">
              <h3 className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-200">
                Payment Method Breakdown ({data.month})
              </h3>
              <div className="h-56 sm:h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.paymentMethodBreakdown.filter((d: any) => Number(d.amount) > 0)}
                      dataKey="amount"
                      nameKey="method"
                      cx="50%"
                      cy="45%"
                      outerRadius="72%"
                    >
                      {data.paymentMethodBreakdown.map((_: any, i: number) => (
                        <Cell key={i} fill={pieColors[i % pieColors.length]} />
                      ))}
                    </Pie>
                    <Legend verticalAlign="bottom" height={32} />
                    <Tooltip formatter={(v: any) => formatINR(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
