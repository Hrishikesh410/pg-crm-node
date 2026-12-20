import {
  Home,
  CalendarCheck,
  Users,
  IndianRupee,
  BedDouble,
  CalendarClock,
  ArrowLeftRight,
  Building2,
  Receipt,
  ShieldCheck,
  Zap,
  Wallet,
  Wrench,
  FileBarChart2,
  type LucideIcon,
} from 'lucide-react';
import type { AppConfig } from './appConfig';
import { isFeatureEnabled, type FeatureFlagKey } from './featureFlags';

export interface NavItemConfig {
  id: string;
  to: string;
  label: string;
  mobileLabel?: string;
  icon: LucideIcon;
  feature: FeatureFlagKey;
  group: 'main' | 'more';
  showInMobileBottom?: boolean;
  end?: boolean;
}

export const defaultNavigationItems: NavItemConfig[] = [
  {
    id: 'home',
    to: '/',
    label: 'Home',
    icon: Home,
    feature: 'dashboard',
    group: 'main',
    showInMobileBottom: true,
    end: true,
  },
  {
    id: 'bookings',
    to: '/bookings',
    label: 'Bookings',
    icon: CalendarCheck,
    feature: 'bookings',
    group: 'main',
    showInMobileBottom: true,
  },
  {
    id: 'residents',
    to: '/residents',
    label: 'Residents',
    icon: Users,
    feature: 'residents',
    group: 'main',
    showInMobileBottom: true,
  },
  {
    id: 'unpaid',
    to: '/unpaid',
    label: 'Who has not paid',
    mobileLabel: 'Unpaid',
    icon: IndianRupee,
    feature: 'payments',
    group: 'main',
    showInMobileBottom: true,
  },
  {
    id: 'empty-beds',
    to: '/empty-beds',
    label: 'Empty beds',
    icon: BedDouble,
    feature: 'properties',
    group: 'main',
  },
  {
    id: 'leaving-soon',
    to: '/leaving-soon',
    label: 'Leaving soon',
    icon: CalendarClock,
    feature: 'stays',
    group: 'main',
  },
  {
    id: 'stays',
    to: '/stays',
    label: 'Move-In / Out',
    icon: ArrowLeftRight,
    feature: 'stays',
    group: 'main',
  },
  {
    id: 'properties',
    to: '/properties',
    label: 'Properties & Beds setup',
    icon: Building2,
    feature: 'properties',
    group: 'more',
  },
  {
    id: 'rent',
    to: '/rent',
    label: 'Rent & Invoices',
    icon: Receipt,
    feature: 'payments',
    group: 'more',
  },
  {
    id: 'deposits',
    to: '/deposits',
    label: 'Security Deposits',
    icon: ShieldCheck,
    feature: 'deposits',
    group: 'more',
  },
  {
    id: 'electricity',
    to: '/electricity',
    label: 'Electricity',
    icon: Zap,
    feature: 'electricity',
    group: 'more',
  },
  {
    id: 'expenses',
    to: '/expenses',
    label: 'Expenses',
    icon: Wallet,
    feature: 'expenses',
    group: 'more',
  },
  {
    id: 'maintenance',
    to: '/maintenance',
    label: 'Maintenance',
    icon: Wrench,
    feature: 'maintenance',
    group: 'more',
  },
  {
    id: 'reports',
    to: '/reports',
    label: 'Reports & Charts',
    icon: FileBarChart2,
    feature: 'reports',
    group: 'more',
  },
];

export function getConfiguredNavigation(config: AppConfig) {
  const resolveLabel = (item: NavItemConfig) =>
    config.navigation.labels[item.id] ?? item.label;

  const visibleItems = defaultNavigationItems
    .filter((item) => isFeatureEnabled(config.features, item.feature))
    .map((item) => ({
      ...item,
      label: resolveLabel(item),
    }));

  return {
    mainNavItems: visibleItems.filter((item) => item.group === 'main'),
    moreNavItems: visibleItems.filter((item) => item.group === 'more'),
    mobileBottomItems: visibleItems.filter((item) => item.showInMobileBottom),
  };
}
