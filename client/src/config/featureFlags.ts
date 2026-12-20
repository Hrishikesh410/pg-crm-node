export type FeatureFlagKey =
  | 'dashboard'
  | 'bookings'
  | 'residents'
  | 'payments'
  | 'properties'
  | 'stays'
  | 'deposits'
  | 'electricity'
  | 'expenses'
  | 'maintenance'
  | 'reports';

export type FeatureFlagsConfig = Record<FeatureFlagKey, boolean>;

export const defaultFeatureFlags: FeatureFlagsConfig = {
  dashboard: true,
  bookings: true,
  residents: true,
  payments: true,
  properties: true,
  stays: true,
  deposits: true,
  electricity: true,
  expenses: true,
  maintenance: true,
  reports: true,
};

export function isFeatureEnabled(
  features: Partial<FeatureFlagsConfig> | undefined,
  key: FeatureFlagKey
): boolean {
  if (!features) return defaultFeatureFlags[key];
  return features[key] ?? defaultFeatureFlags[key];
}
