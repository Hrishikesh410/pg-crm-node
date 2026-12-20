import React from 'react';
import { statusBadgeClass } from '@/utils';

export interface BadgeProps {
  status: string;
  label?: string;
}

export function Badge({ status, label }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium leading-5 ${statusBadgeClass(status)}`}
    >
      {(label ?? status).replace(/_/g, ' ')}
    </span>
  );
}
