import React, { lazy } from 'react';
import type { FeatureFlagKey } from '@/config';

const HomePage = lazy(() => import('@/features/dashboard').then((m) => ({ default: m.HomePage })));
const UnpaidPage = lazy(() => import('@/features/payments').then((m) => ({ default: m.UnpaidPage })));
const RentPage = lazy(() => import('@/features/payments').then((m) => ({ default: m.RentPage })));
const EmptyBedsPage = lazy(() =>
  import('@/features/properties').then((m) => ({ default: m.EmptyBedsPage }))
);
const PropertiesPage = lazy(() =>
  import('@/features/properties').then((m) => ({ default: m.PropertiesPage }))
);
const LeavingSoonPage = lazy(() =>
  import('@/features/stays').then((m) => ({ default: m.LeavingSoonPage }))
);
const StaysPage = lazy(() => import('@/features/stays').then((m) => ({ default: m.StaysPage })));
const BookingsPage = lazy(() =>
  import('@/features/bookings').then((m) => ({ default: m.BookingsPage }))
);
const ResidentsPage = lazy(() =>
  import('@/features/residents').then((m) => ({ default: m.ResidentsPage }))
);
const DepositsPage = lazy(() =>
  import('@/features/deposits').then((m) => ({ default: m.DepositsPage }))
);
const ElectricityPage = lazy(() =>
  import('@/features/electricity').then((m) => ({ default: m.ElectricityPage }))
);
const ExpensesPage = lazy(() =>
  import('@/features/expenses').then((m) => ({ default: m.ExpensesPage }))
);
const MaintenancePage = lazy(() =>
  import('@/features/maintenance').then((m) => ({ default: m.MaintenancePage }))
);
const ReportsPage = lazy(() =>
  import('@/features/reports').then((m) => ({ default: m.ReportsPage }))
);
const BrandingSettingsPage = lazy(() =>
  import('@/features/branding').then((m) => ({ default: m.BrandingSettingsPage }))
);

export interface AppRouteDefinition {
  path: string;
  feature: FeatureFlagKey;
  element: React.ComponentType;
}

export const PROTECTED_ROUTES: AppRouteDefinition[] = [
  { path: '/', feature: 'dashboard', element: HomePage },
  { path: '/unpaid', feature: 'payments', element: UnpaidPage },
  { path: '/empty-beds', feature: 'properties', element: EmptyBedsPage },
  { path: '/leaving-soon', feature: 'stays', element: LeavingSoonPage },
  { path: '/properties', feature: 'properties', element: PropertiesPage },
  { path: '/bookings', feature: 'bookings', element: BookingsPage },
  { path: '/residents', feature: 'residents', element: ResidentsPage },
  { path: '/stays', feature: 'stays', element: StaysPage },
  { path: '/rent', feature: 'payments', element: RentPage },
  { path: '/deposits', feature: 'deposits', element: DepositsPage },
  { path: '/electricity', feature: 'electricity', element: ElectricityPage },
  { path: '/expenses', feature: 'expenses', element: ExpensesPage },
  { path: '/maintenance', feature: 'maintenance', element: MaintenancePage },
  { path: '/reports', feature: 'reports', element: ReportsPage },
  { path: '/settings/branding', feature: 'dashboard', element: BrandingSettingsPage },
];
