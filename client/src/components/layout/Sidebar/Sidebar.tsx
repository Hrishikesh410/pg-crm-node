import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  MoreHorizontal,
  ChevronDown,
  ChevronRight,
  Moon,
  Sun,
  LogOut,
  KeyRound,
  Palette,
} from 'lucide-react';
import { useAppConfig, useAuth, useBranding, useTheme } from '@/contexts';
import type { NavItemConfig } from '@/config';
import { BrandLogo } from '@/components/shared';
import { Button } from '@/components/ui';

export interface SidebarProps {
  mainNavItems: NavItemConfig[];
  moreNavItems: NavItemConfig[];
  onOpenChangePassword?: () => void;
}

export function Sidebar({ mainNavItems, moreNavItems, onOpenChangePassword }: SidebarProps) {
  const { config } = useAppConfig();
  const { user, logout } = useAuth();
  const { canManageBranding } = useBranding();
  const { dark, toggle } = useTheme();
  const [moreOpen, setMoreOpen] = useState(false);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-[40px] items-center gap-3 rounded-button px-3.5 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
      isActive
        ? 'bg-brand-500 text-white shadow-sm'
        : 'text-[var(--color-sidebar-text)] hover:bg-sidebar-hover'
    }`;

  return (
    <aside
      aria-label="Sidebar"
      className="hidden h-full w-64 shrink-0 border-r border-[var(--color-sidebar-border)] bg-sidebar text-[var(--color-sidebar-text)] lg:flex lg:flex-col"
    >
      <div className="flex h-16 items-center gap-3 border-b border-[var(--color-sidebar-border)] px-5">
        <BrandLogo size="md" decorative />
        <div className="min-w-0">
          <div className="truncate font-serif text-base font-bold tracking-tight text-[var(--color-sidebar-title)]">
            {config.appName}
          </div>
          <div className="truncate text-xs text-[var(--color-sidebar-muted)]">
            {config.sidebarSubtitle}
          </div>
        </div>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 space-y-1 overflow-y-auto p-3">
        {mainNavItems.map((item) => (
          <NavLink key={item.id} to={item.to} end={item.end} className={linkClass}>
            <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}

        {moreNavItems.length > 0 && (
          <div className="pt-2">
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-controls="sidebar-more-nav"
              onClick={() => setMoreOpen((o) => !o)}
              className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-button px-3.5 py-2 text-sm font-semibold text-[var(--color-sidebar-muted)] transition hover:bg-sidebar-hover hover:text-[var(--color-sidebar-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <span className="flex items-center gap-3">
                <MoreHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>More</span>
              </span>
              {moreOpen ? (
                <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
            </button>
            {moreOpen && (
              <div id="sidebar-more-nav" className="mt-1 space-y-1 pl-3">
                {moreNavItems.map((item) => (
                  <NavLink key={item.id} to={item.to} className={linkClass}>
                    <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        )}

        {canManageBranding && (
          <div className="pt-2">
            <div className="px-3.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-sidebar-muted)]">
              Settings
            </div>
            <NavLink to="/settings/branding" className={linkClass}>
              <Palette className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Branding</span>
            </NavLink>
          </div>
        )}
      </nav>

      <div className="border-t border-[var(--color-sidebar-border)] p-4">
        <div className="mb-3 space-y-0.5 truncate text-xs text-[var(--color-sidebar-muted)]">
          <div className="truncate font-semibold text-[var(--color-sidebar-text)]">
            {user?.name}
          </div>
          <div className="truncate">{user?.email}</div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={toggle}
            aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            leftIcon={dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            className="flex-1"
          >
            {dark ? 'Light' : 'Dark'}
          </Button>
          {onOpenChangePassword && !user?.isDemoAccount && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenChangePassword}
              aria-label="Change password"
              title="Change password"
              className="min-w-[36px] px-2.5"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={logout}
            aria-label="Sign out"
            title="Sign out"
            className="min-w-[36px] px-2.5 text-rose-600 dark:text-rose-400"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </aside>
  );
}
