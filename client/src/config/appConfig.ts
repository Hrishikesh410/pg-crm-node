import defaultLogoMarkUrl from '@/assets/branding/logo-mark.png';
import defaultLogoFullUrl from '@/assets/branding/logo-full.png';
import { defaultTheme, type ThemeBrandingConfig } from '@/themes/defaultTheme';
import { defaultFeatureFlags, type FeatureFlagsConfig } from './featureFlags';
import { getEnvironmentConfigOverrides, getRuntimeConfigOverrides } from './environment';

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Array<infer U>
    ? Array<U>
    : T[K] extends object
    ? DeepPartial<T[K]>
    : T[K];
};

export interface AppConfig {
  appName: string;
  shortName: string;
  companyName: string;
  tagline: string;
  sidebarSubtitle: string;
  logo: string;
  logoFull?: string;
  logoMark: string;
  exportPrefix: string;
  branding: ThemeBrandingConfig;
  features: FeatureFlagsConfig;
  locale: {
    currency: string;
    locale: string;
    phoneCountryCode: string;
  };
  api: {
    baseUrl: string;
  };
  auth: {
    defaultEmail: string;
    emailPlaceholder: string;
    demoCredentialsHint: string;
  };
  navigation: {
    labels: Record<string, string>;
  };
}

export const defaultAppConfig: AppConfig = {
  appName: 'AWAAS',
  shortName: 'AWAAS',
  companyName: 'Awaas Coliving & PG',
  tagline: 'Coliving & PG Management Platform',
  sidebarSubtitle: 'Coliving & PG',
  logo: defaultLogoMarkUrl,
  logoFull: defaultLogoFullUrl,
  logoMark: 'A',
  exportPrefix: 'awaas-pg',
  branding: { ...defaultTheme },
  features: { ...defaultFeatureFlags },
  locale: {
    currency: 'INR',
    locale: 'en-IN',
    phoneCountryCode: '91',
  },
  api: {
    baseUrl: '/api',
  },
  auth: {
    defaultEmail: '',
    emailPlaceholder: 'owner@organization.com',
    demoCredentialsHint: '',
  },
  navigation: {
    labels: {},
  },
};

function stripUndefined<T extends object>(obj: T | undefined): Partial<T> {
  if (!obj) return {};
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result as Partial<T>;
}

export function mergeAppConfig(
  base: AppConfig,
  ...overrides: Array<DeepPartial<AppConfig> | undefined>
): AppConfig {
  let acc: AppConfig = base;
  for (const next of overrides) {
    if (!next) continue;
    const topLevel = stripUndefined(next);
    const nextLabels = stripUndefined(next.navigation?.labels) as Record<string, string>;
    acc = {
      ...acc,
      ...(topLevel as Partial<AppConfig>),
      branding: {
        ...acc.branding,
        ...(stripUndefined(next.branding) as Partial<AppConfig['branding']>),
      },
      features: {
        ...acc.features,
        ...(stripUndefined(next.features) as Partial<AppConfig['features']>),
      },
      locale: {
        ...acc.locale,
        ...(stripUndefined(next.locale) as Partial<AppConfig['locale']>),
      },
      api: {
        ...acc.api,
        ...(stripUndefined(next.api) as Partial<AppConfig['api']>),
      },
      auth: {
        ...acc.auth,
        ...(stripUndefined(next.auth) as Partial<AppConfig['auth']>),
      },
      navigation: {
        labels: {
          ...acc.navigation.labels,
          ...nextLabels,
        },
      },
    };
  }
  return acc;
}

export function resolveAppConfig(runtimeOverride?: DeepPartial<AppConfig>): AppConfig {
  return mergeAppConfig(
    defaultAppConfig,
    getEnvironmentConfigOverrides(),
    getRuntimeConfigOverrides(),
    runtimeOverride
  );
}

const appConfig: AppConfig = resolveAppConfig();

export default appConfig;
