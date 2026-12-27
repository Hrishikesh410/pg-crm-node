import React, { useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import { KeyRound, Palette, X } from 'lucide-react';
import { useAppConfig, useAuth, useBranding, useTheme } from '@/contexts';
import type { NavItemConfig } from '@/config';
import { Button } from '@/components/ui';

export interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  mainNavItems: NavItemConfig[];
  moreNavItems: NavItemConfig[];
  onOpenChangePassword?: () => void;
}

export function MobileDrawer({
  open,
  onClose,
  mainNavItems,
  moreNavItems,
  onOpenChangePassword,
}: MobileDrawerProps) {
  const { config } = useAppConfig();
  const { user, logout } = useAuth();
  const { canManageBranding } = useBranding();
  const { dark, toggle } = useTheme();

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open) return null;

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-[40px] items-center gap-3 rounded-button px-3.5 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
      isActive
        ? 'bg-brand-500 text-white shadow-sm'
        : 'text-[var(--color-sidebar-text)] hover:bg-sidebar-hover'
    }`;

  return (
    <div
      id="mobile-nav-drawer"
      role="dialog"
      aria-modal="true"
      aria-label="Navigation menu"
      className="fixed inset-0 z-50 flex lg:hidden"
    >
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative flex w-72 max-w-[85vw] flex-col bg-sidebar text-[var(--color-sidebar-text)] shadow-2xl">
        <div className="flex h-16 items-center justify-between gap-2 border-b border-[var(--color-sidebar-border)] px-4">
          <span className="truncate font-serif text-base font-bold text-[var(--color-sidebar-title)]">
            {config.appName}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-button text-[var(--color-sidebar-muted)] transition hover:bg-sidebar-hover hover:text-[var(--color-sidebar-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <nav aria-label="Mobile navigation" className="flex-1 space-y-1 overflow-y-auto p-3">
          <div className="px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-sidebar-muted)]">
            Daily
          </div>
          {mainNavItems.map((item) => (
            <NavLink
              key={item.id}
              to={item.to}
              end={item.end}
              onClick={onClose}
              className={linkClass}
            >
              <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          ))}
          {moreNavItems.length > 0 && (
            <>
              <div className="px-3.5 pb-1.5 pt-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-sidebar-muted)]">
                More &amp; Setup
              </div>
              {moreNavItems.map((item) => (
                <NavLink key={item.id} to={item.to} onClick={onClose} className={linkClass}>
                  <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              ))}
            </>
          )}
          {canManageBranding && (
            <>
              <div className="px-3.5 pb-1.5 pt-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-sidebar-muted)]">
                Settings
              </div>
              <NavLink to="/settings/branding" onClick={onClose} className={linkClass}>
                <Palette className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Branding</span>
              </NavLink>
            </>
          )}
        </nav>
        <div className="flex items-center gap-2 border-t border-[var(--color-sidebar-border)] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <Button variant="secondary" size="sm" onClick={toggle} className="flex-1">
            {dark ? 'Light Mode' : 'Dark Mode'}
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
          <Button variant="danger" size="sm" onClick={logout}>
            Logout
          </Button>
        </div>
      </div>
    </div>
  );
}
