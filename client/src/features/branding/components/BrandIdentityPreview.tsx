import React from 'react';
import { Building2, Home, Lock, Users } from 'lucide-react';

export interface BrandIdentityPreviewProps {
  brandName: string;
  logoUrl: string | null;
  primaryColor?: string;
}

export function BrandIdentityPreview({
  brandName,
  logoUrl,
  primaryColor = '#C24D33',
}: BrandIdentityPreviewProps) {
  const displayName = brandName.trim() || 'Your PG Brand';
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <div className="space-y-4">
      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Live Identity Preview
      </div>

      {/* Sidebar Preview */}
      <div className="overflow-hidden rounded-card border border-theme-border bg-surface shadow-sm">
        <div className="border-b border-theme-border bg-surface-muted/60 px-3.5 py-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Sidebar Header
        </div>
        <div className="flex items-center gap-3 p-4">
          {logoUrl ? (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
              <img src={logoUrl} alt="" className="h-full w-full object-contain" />
            </div>
          ) : (
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white shadow-sm"
              style={{ backgroundColor: primaryColor }}
            >
              {initial}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate font-serif text-base font-bold text-slate-900 dark:text-white">
              {displayName}
            </div>
            <div className="truncate text-xs text-slate-500 dark:text-slate-400">
              Coliving &amp; PG
            </div>
          </div>
        </div>
        <div className="space-y-1 px-3 pb-3">
          <div
            className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-white"
            style={{ backgroundColor: primaryColor }}
          >
            <Home className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Home</span>
          </div>
          <div className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Residents</span>
          </div>
        </div>
      </div>

      {/* Login Card Preview */}
      <div className="overflow-hidden rounded-card border border-theme-border bg-surface shadow-sm">
        <div className="border-b border-theme-border bg-surface-muted/60 px-3.5 py-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Sign-in Experience
        </div>
        <div className="flex flex-col items-center p-5 text-center">
          {logoUrl ? (
            <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
              <img src={logoUrl} alt="" className="h-full w-full object-contain" />
            </div>
          ) : (
            <div
              className="flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-sm"
              style={{ backgroundColor: primaryColor }}
            >
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
          <div className="mt-3 font-serif text-base font-bold text-slate-900 dark:text-white">
            {displayName}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Coliving &amp; PG Management Platform
          </div>
          <div
            className="mt-3 flex w-full max-w-[180px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
            style={{ backgroundColor: primaryColor }}
          >
            <Lock className="h-3 w-3" aria-hidden="true" />
            <span>Sign In</span>
          </div>
        </div>
      </div>
    </div>
  );
}
