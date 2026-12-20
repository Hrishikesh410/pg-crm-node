import React from 'react';
import type { LucideIcon } from 'lucide-react';

export type HomeTileTone = 'rose' | 'emerald' | 'amber' | 'brand' | 'sky' | 'slate';

export interface HomeTileProps {
  icon: LucideIcon;
  title: string;
  count: string;
  sub: string;
  tone: HomeTileTone;
  onClick: () => void;
}

const TILE_STYLES: Record<HomeTileTone, string> = {
  rose: 'border-rose-200 hover:border-rose-400 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/30',
  emerald: 'border-emerald-200 hover:border-emerald-400 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/30',
  amber: 'border-amber-200 hover:border-amber-400 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/30',
  brand: 'border-brand-200 hover:border-brand-400 bg-brand-50/50 dark:border-brand-900/60 dark:bg-brand-950/30',
  sky: 'border-sky-200 hover:border-sky-400 bg-sky-50/50 dark:border-sky-900/60 dark:bg-sky-950/30',
  slate: 'border-slate-200 hover:border-slate-400 bg-white dark:border-slate-800 dark:bg-slate-900',
};

const ICON_COLORS: Record<HomeTileTone, string> = {
  rose: 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300',
  emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300',
  brand: 'bg-brand-100 text-brand-700 dark:bg-brand-900/60 dark:text-brand-300',
  sky: 'bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300',
  slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export function HomeTile({ icon: Icon, title, count, sub, tone, onClick }: HomeTileProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col justify-between rounded-2xl border-2 p-4 text-left shadow-sm transition hover:shadow-md sm:p-6 ${TILE_STYLES[tone]}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-slate-800 dark:text-slate-100 sm:text-base">{title}</span>
        <div className={`shrink-0 rounded-xl p-2.5 sm:p-3 ${ICON_COLORS[tone]}`}>
          <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
        </div>
      </div>
      <div className="mt-4 sm:mt-5">
        <div className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          {count}
        </div>
        <div className="mt-1 text-xs text-slate-600 dark:text-slate-300 sm:text-sm">{sub}</div>
      </div>
    </button>
  );
}
