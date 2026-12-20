export { default as appConfig, defaultAppConfig, mergeAppConfig, resolveAppConfig } from './appConfig';
export type { AppConfig, DeepPartial } from './appConfig';
export { defaultFeatureFlags, isFeatureEnabled } from './featureFlags';
export type { FeatureFlagKey, FeatureFlagsConfig } from './featureFlags';
export { defaultNavigationItems, getConfiguredNavigation } from './navigation';
export type { NavItemConfig } from './navigation';
export { getEnvironmentConfigOverrides, getRuntimeConfigOverrides } from './environment';
