import React from 'react';
import { HelpTip } from '@/components/ui';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  helpText?: string;
  actions?: React.ReactNode;
}

export function PageHeader({ title, subtitle, helpText, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <h1 className="flex flex-wrap items-center gap-1.5 text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
          <span>{title}</span>
          {helpText && <HelpTip text={helpText} />}
        </h1>
        {subtitle && (
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400 sm:text-sm">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 [&>*]:flex-1 sm:[&>*]:flex-initial">
          {actions}
        </div>
      )}
    </div>
  );
}
