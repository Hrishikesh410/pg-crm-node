import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useAppConfig, useAuth } from '@/contexts';
import { formatINR } from '@/utils';
import { SearchBar } from '@/components/shared';
import { useOperationsSearch } from '@/features/dashboard';

export interface HeaderProps {
  drawerOpen?: boolean;
  onOpenMobileDrawer: () => void;
}

export function Header({ drawerOpen = false, onOpenMobileDrawer }: HeaderProps) {
  const { config } = useAppConfig();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [topSearch, setTopSearch] = useState('');
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const { data: searchResults = [] } = useOperationsSearch('ops-search-top', topSearch);
  const showResults = topSearch.trim().length >= 2;

  useEffect(() => {
    if (!showResults) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTopSearch('');
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setTopSearch('');
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showResults]);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-theme-border bg-surface px-4 sm:px-6 lg:px-8">
      <div className="flex shrink-0 items-center gap-2.5 lg:hidden">
        <button
          type="button"
          onClick={onOpenMobileDrawer}
          aria-label="Open navigation menu"
          aria-expanded={drawerOpen}
          aria-controls="mobile-nav-drawer"
          className="inline-flex h-10 w-10 items-center justify-center rounded-button text-slate-700 transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-slate-200"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <span className="hidden font-serif text-base font-bold text-[var(--color-sidebar-title)] sm:inline">
          {config.shortName}
        </span>
      </div>

      <div ref={searchBoxRef} className="relative min-w-0 flex-1 sm:max-w-md lg:max-w-lg">
        <SearchBar
          value={topSearch}
          onChange={setTopSearch}
          placeholder="Search name, mobile, room, or bed..."
          ariaLabel="Search residents by name, mobile, room, or bed"
          className="w-full"
        />
        {showResults && (
          <div
            role="listbox"
            aria-label="Resident search results"
            className="card absolute left-0 right-0 top-12 z-40 max-h-72 overflow-y-auto p-1.5 shadow-xl"
          >
            {searchResults.length === 0 ? (
              <div role="status" className="p-3 text-center text-xs text-slate-500 dark:text-slate-400">
                No matches found
              </div>
            ) : (
              searchResults.map((r: any) => (
                <button
                  key={r.residentId}
                  type="button"
                  role="option"
                  onClick={() => {
                    setTopSearch('');
                    navigate(`/residents?openId=${r.residentId}`);
                  }}
                  className="flex min-h-[40px] w-full items-center justify-between gap-3 rounded-button px-3 py-2 text-left text-xs transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-900 dark:text-white">
                      {r.residentName}
                    </div>
                    <div className="truncate text-slate-600 dark:text-slate-400">
                      {r.mobile} {r.bedLabel ? `• Room ${r.roomNumber} / ${r.bedLabel}` : ''}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-bold ${
                      Number(r.outstandingDues) > 0 ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {Number(r.outstandingDues) > 0 ? formatINR(r.outstandingDues) : 'Paid'}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      <div className="hidden shrink-0 items-center gap-2 md:flex">
        <span className="text-xs text-slate-600 dark:text-slate-400">
          Logged in as <strong className="text-slate-900 dark:text-slate-100">{user?.name}</strong>
        </span>
      </div>
    </header>
  );
}
