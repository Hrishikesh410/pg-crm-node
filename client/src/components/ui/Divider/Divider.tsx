import React from 'react';

export interface DividerProps {
  orientation?: 'horizontal' | 'vertical';
  label?: string;
  className?: string;
}

export function Divider({
  orientation = 'horizontal',
  label,
  className = '',
}: DividerProps) {
  if (orientation === 'vertical') {
    return (
      <div
        role="separator"
        aria-orientation="vertical"
        className={`h-full w-px self-stretch bg-[var(--color-border)] ${className}`}
      />
    );
  }

  if (label) {
    return (
      <div role="separator" className={`flex items-center gap-3 ${className}`}>
        <div className="h-px flex-1 bg-[var(--color-border)]" />
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
        <div className="h-px flex-1 bg-[var(--color-border)]" />
      </div>
    );
  }

  return (
    <hr
      role="separator"
      className={`my-2 border-0 border-t border-theme-border ${className}`}
    />
  );
}
