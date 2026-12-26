import React from 'react';
import {
  BedDouble,
  Building2,
  CalendarCheck,
  Home,
  IndianRupee,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import type { GeneratedThemePalette } from '../types';

export interface LiveCrmPreviewProps {
  brandName: string;
  logoUrl: string | null;
  palette: GeneratedThemePalette;
}

const PREVIEW_NAV = [
  { label: 'Home', icon: Home, active: true },
  { label: 'Bookings', icon: CalendarCheck, active: false },
  { label: 'Residents', icon: Users, active: false },
  { label: 'Unpaid Rent', icon: IndianRupee, active: false },
  { label: 'Properties', icon: Building2, active: false },
];

const PREVIEW_ROWS = [
  { name: 'Aarav Mehta', room: '101-A', rent: '₹12,000', status: 'Paid', tone: 'success' },
  { name: 'Priya Nair', room: '102-A', rent: '₹11,000', status: 'Partial', tone: 'warning' },
  { name: 'Rohan Kulkarni', room: '201-B', rent: '₹14,500', status: 'Overdue', tone: 'danger' },
];

export function LiveCrmPreview({ brandName, logoUrl, palette }: LiveCrmPreviewProps) {
  const displayName = brandName.trim() || 'Your PG CRM';
  const initial = displayName.charAt(0).toUpperCase();
  const cfg = palette.themeConfiguration || {};
  const isDark = palette.themeMode === 'dark';

  const sidebarBorder = cfg.sidebarBorderColor || palette.borderColor;
  const sidebarTitle = cfg.sidebarTitleColor || palette.sidebarText;
  const sidebarMuted = cfg.sidebarMutedColor || palette.mutedColor;
  const surfaceMuted = cfg.surfaceMutedColor || (isDark ? '#1E293B' : '#F1F5F9');

  const badgeStyle = (tone: string) => {
    if (tone === 'success') {
      return isDark
        ? { backgroundColor: '#064E3B', color: '#6EE7B7' }
        : { backgroundColor: '#ECFDF5', color: '#047857' };
    }
    if (tone === 'warning') {
      return isDark
        ? { backgroundColor: '#78350F', color: '#FDE68A' }
        : { backgroundColor: '#FFFBEB', color: '#B45309' };
    }
    return isDark
      ? { backgroundColor: '#881337', color: '#FDA4AF' }
      : { backgroundColor: '#FFF1F2', color: '#BE123C' };
  };

  return (
    <div
      data-testid="live-crm-preview"
      className="overflow-hidden rounded-2xl border shadow-lg transition-colors duration-200"
      style={{
        backgroundColor: palette.backgroundColor,
        borderColor: palette.borderColor,
        color: palette.textColor,
      }}
    >
      <div className="flex min-h-[420px] flex-col md:flex-row">
        {/* Preview Sidebar */}
        <aside
          className="flex w-full shrink-0 flex-col border-b p-3 md:w-52 md:border-b-0 md:border-r"
          style={{
            backgroundColor: palette.sidebarBackground,
            borderColor: sidebarBorder,
            color: palette.sidebarText,
          }}
        >
          <div
            className="mb-3 flex items-center gap-2.5 border-b pb-3"
            style={{ borderColor: sidebarBorder }}
          >
            {logoUrl ? (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1 shadow-sm">
                <img src={logoUrl} alt="" className="h-full w-full object-contain" />
              </div>
            ) : (
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                style={{ backgroundColor: palette.primaryColor }}
              >
                {initial}
              </div>
            )}
            <div className="min-w-0">
              <div
                className="truncate font-serif text-sm font-bold"
                style={{ color: sidebarTitle }}
              >
                {displayName}
              </div>
              <div className="truncate text-[10px]" style={{ color: sidebarMuted }}>
                Coliving &amp; PG
              </div>
            </div>
          </div>

          <div className="flex flex-row gap-1 overflow-x-auto md:flex-col">
            {PREVIEW_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors"
                  style={
                    item.active
                      ? { backgroundColor: palette.primaryColor, color: '#FFFFFF' }
                      : { color: palette.sidebarText }
                  }
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Preview Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Preview Header */}
          <div
            className="flex items-center justify-between gap-3 border-b px-4 py-3"
            style={{
              backgroundColor: palette.surfaceColor,
              borderColor: palette.borderColor,
            }}
          >
            <div
              className="flex max-w-xs flex-1 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
              style={{
                backgroundColor: palette.backgroundColor,
                borderColor: palette.borderColor,
                color: palette.mutedColor,
              }}
            >
              <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Search resident, room, or bed...</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: surfaceMuted,
                  color: palette.secondaryColor,
                }}
              >
                Admin
              </span>
            </div>
          </div>

          {/* Preview Body */}
          <div className="flex-1 space-y-4 p-4">
            {/* Title + Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold" style={{ color: palette.textColor }}>
                  Operations Overview
                </h4>
                <p className="text-[11px]" style={{ color: palette.mutedColor }}>
                  Real-time occupancy and monthly rent collection
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: palette.surfaceColor,
                    borderColor: palette.borderColor,
                    color: palette.textColor,
                  }}
                >
                  Export
                </span>
                <span
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-sm"
                  style={{ backgroundColor: palette.primaryColor }}
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  Add Resident
                </span>
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {[
                { label: 'Occupancy', value: '92%', sub: '46 / 50 beds', icon: BedDouble },
                { label: 'Collected', value: '₹4,82,000', sub: 'This month', icon: IndianRupee },
                { label: 'Active Residents', value: '46', sub: '3 moving in', icon: Users },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="rounded-xl border p-3 shadow-sm"
                    style={{
                      backgroundColor: palette.surfaceColor,
                      borderColor: palette.borderColor,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium" style={{ color: palette.mutedColor }}>
                        {stat.label}
                      </span>
                      <Icon
                        className="h-3.5 w-3.5"
                        style={{ color: palette.secondaryColor }}
                        aria-hidden="true"
                      />
                    </div>
                    <div className="mt-1 text-base font-bold" style={{ color: palette.textColor }}>
                      {stat.value}
                    </div>
                    <div className="text-[10px]" style={{ color: palette.mutedColor }}>
                      {stat.sub}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Table + Input preview */}
            <div
              className="overflow-hidden rounded-xl border"
              style={{
                backgroundColor: palette.surfaceColor,
                borderColor: palette.borderColor,
              }}
            >
              <div
                className="flex items-center justify-between border-b px-3.5 py-2.5"
                style={{ borderColor: palette.borderColor }}
              >
                <span className="text-xs font-semibold" style={{ color: palette.textColor }}>
                  Recent Rent Status
                </span>
                <input
                  type="text"
                  readOnly
                  value="Filter residents..."
                  aria-label="Preview filter input"
                  className="w-32 rounded-md border px-2 py-1 text-[11px] focus:outline-none"
                  style={{
                    backgroundColor: palette.backgroundColor,
                    borderColor: palette.borderColor,
                    color: palette.mutedColor,
                  }}
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr
                      className="border-b text-[10px] uppercase tracking-wider"
                      style={{
                        backgroundColor: surfaceMuted,
                        borderColor: palette.borderColor,
                        color: palette.mutedColor,
                      }}
                    >
                      <th className="px-3.5 py-2 font-semibold">Resident</th>
                      <th className="px-3.5 py-2 font-semibold">Bed</th>
                      <th className="px-3.5 py-2 font-semibold">Rent</th>
                      <th className="px-3.5 py-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PREVIEW_ROWS.map((row) => (
                      <tr
                        key={row.name}
                        className="border-b last:border-b-0"
                        style={{ borderColor: palette.borderColor }}
                      >
                        <td className="px-3.5 py-2 font-medium" style={{ color: palette.textColor }}>
                          {row.name}
                        </td>
                        <td className="px-3.5 py-2" style={{ color: palette.mutedColor }}>
                          {row.room}
                        </td>
                        <td className="px-3.5 py-2 font-mono text-[11px]" style={{ color: palette.textColor }}>
                          {row.rent}
                        </td>
                        <td className="px-3.5 py-2">
                          <span
                            className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            style={badgeStyle(row.tone)}
                          >
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
