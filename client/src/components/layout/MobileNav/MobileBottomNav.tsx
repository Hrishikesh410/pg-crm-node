import React from 'react';
import { NavLink } from 'react-router-dom';
import { MoreHorizontal } from 'lucide-react';
import type { NavItemConfig } from '@/config';

export interface MobileBottomNavProps {
  items: NavItemConfig[];
  drawerOpen?: boolean;
  onOpenMore: () => void;
}

export function MobileBottomNav({
  items,
  drawerOpen = false,
  onOpenMore,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Bottom navigation"
      className="fixed bottom-0 left-0 right-0 z-30 flex border-t border-theme-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {items.map((item) => (
        <NavLink
          key={item.id}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            `flex min-h-[54px] min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1.5 py-2 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 ${
              isActive
                ? 'text-brand-500 dark:text-brand-300'
                : 'text-slate-600 dark:text-slate-400'
            }`
          }
        >
          <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="w-full truncate text-center leading-tight">
            {item.mobileLabel ?? item.label}
          </span>
        </NavLink>
      ))}
      <button
        type="button"
        aria-label="Open more navigation items"
        aria-expanded={drawerOpen}
        aria-controls="mobile-nav-drawer"
        onClick={onOpenMore}
        className="flex min-h-[54px] min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1.5 py-2 text-[11px] font-medium text-slate-600 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 dark:text-slate-400"
      >
        <MoreHorizontal className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="w-full truncate text-center leading-tight">More</span>
      </button>
    </nav>
  );
}
