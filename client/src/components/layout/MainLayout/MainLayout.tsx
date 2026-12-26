import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { getConfiguredNavigation } from '@/config';
import { useAppConfig } from '@/contexts';
import { ErrorBoundary } from '@/components/shared';
import { LoadingState } from '@/components/ui';
import { ChangePasswordModal } from '@/features/authentication/components/ChangePasswordModal';
import { Sidebar } from '../Sidebar/Sidebar';
import { Header } from '../Header/Header';
import { MobileDrawer } from '../MobileNav/MobileDrawer';
import { MobileBottomNav } from '../MobileNav/MobileBottomNav';

export function MainLayout() {
  const { config } = useAppConfig();
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  useEffect(() => {
    mainRef.current?.scrollTo?.({ top: 0 });
  }, [pathname]);

  const { mainNavItems, moreNavItems, mobileBottomItems } = useMemo(
    () => getConfiguredNavigation(config),
    [config]
  );

  return (
    <div className="flex min-h-[100dvh] w-full overflow-x-clip bg-canvas lg:h-[100dvh] lg:overflow-hidden">
      {/* WCAG 2.4.1 Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-button focus:bg-brand-500 focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-brand-400 focus:ring-offset-2"
      >
        Skip to main content
      </a>

      <Sidebar
        mainNavItems={mainNavItems}
        moreNavItems={moreNavItems}
        onOpenChangePassword={() => setPasswordModalOpen(true)}
      />

      <MobileDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        mainNavItems={mainNavItems}
        moreNavItems={moreNavItems}
        onOpenChangePassword={() => {
          setDrawerOpen(false);
          setPasswordModalOpen(true);
        }}
      />

      <div className="flex min-w-0 flex-1 flex-col lg:h-full lg:overflow-hidden">
        <Header
          drawerOpen={drawerOpen}
          onOpenMobileDrawer={() => setDrawerOpen(true)}
        />

        <main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 py-4 pb-24 focus:outline-none sm:px-6 sm:py-6 lg:overflow-y-auto lg:px-8 lg:py-8 lg:pb-8"
        >
          <div className="mx-auto w-full max-w-7xl">
            <ErrorBoundary key={pathname}>
              <Suspense fallback={<LoadingState message="Loading page..." />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>

        <MobileBottomNav
          items={mobileBottomItems}
          drawerOpen={drawerOpen}
          onOpenMore={() => setDrawerOpen(true)}
        />
      </div>

      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />
    </div>
  );
}
