import type { DeepPartial } from '@/config/appConfig';
import type { AppConfig } from '@/config/appConfig';

declare global {
  interface Window {
    /**
     * Optional runtime white-label configuration injected before app boot
     * (e.g. via a tenant-specific script tag in index.html or reverse proxy),
     * allowing a single build artifact to serve multiple PG businesses.
     */
    __APP_CONFIG__?: DeepPartial<AppConfig>;
  }
}

function parseBoolEnv(val: string | undefined): boolean | undefined {
  if (val === undefined || val === '') return undefined;
  const normalized = val.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  return undefined;
}

function readEnv(key: string): string | undefined {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const val = env?.[key];
  return val && val.trim().length > 0 ? val.trim() : undefined;
}

export function getEnvironmentConfigOverrides(): DeepPartial<AppConfig> {
  const featureOverrides = {
    dashboard: parseBoolEnv(readEnv('VITE_FEATURE_DASHBOARD')),
    bookings: parseBoolEnv(readEnv('VITE_FEATURE_BOOKINGS')),
    residents: parseBoolEnv(readEnv('VITE_FEATURE_RESIDENTS')),
    payments: parseBoolEnv(readEnv('VITE_FEATURE_PAYMENTS')),
    properties: parseBoolEnv(readEnv('VITE_FEATURE_PROPERTIES')),
    stays: parseBoolEnv(readEnv('VITE_FEATURE_STAYS')),
    deposits: parseBoolEnv(readEnv('VITE_FEATURE_DEPOSITS')),
    electricity: parseBoolEnv(readEnv('VITE_FEATURE_ELECTRICITY')),
    expenses: parseBoolEnv(readEnv('VITE_FEATURE_EXPENSES')),
    maintenance: parseBoolEnv(readEnv('VITE_FEATURE_MAINTENANCE')),
    reports: parseBoolEnv(readEnv('VITE_FEATURE_REPORTS')),
  };

  return {
    appName: readEnv('VITE_APP_NAME'),
    shortName: readEnv('VITE_APP_SHORT_NAME'),
    companyName: readEnv('VITE_COMPANY_NAME'),
    tagline: readEnv('VITE_APP_TAGLINE'),
    sidebarSubtitle: readEnv('VITE_SIDEBAR_SUBTITLE'),
    logo: readEnv('VITE_LOGO_URL'),
    logoFull: readEnv('VITE_LOGO_FULL_URL'),
    logoMark: readEnv('VITE_LOGO_MARK'),
    exportPrefix: readEnv('VITE_EXPORT_PREFIX'),
    branding: {
      primaryColor: readEnv('VITE_PRIMARY_COLOR'),
      primaryHoverColor: readEnv('VITE_PRIMARY_HOVER_COLOR'),
      brandDefaultColor: readEnv('VITE_BRAND_DEFAULT_COLOR'),
      secondaryColor: readEnv('VITE_SECONDARY_COLOR'),
      accentColor: readEnv('VITE_ACCENT_COLOR'),
      backgroundColor: readEnv('VITE_BACKGROUND_COLOR'),
      surfaceColor: readEnv('VITE_SURFACE_COLOR'),
      borderColor: readEnv('VITE_BORDER_COLOR'),
      sidebarColor: readEnv('VITE_SIDEBAR_COLOR'),
      sidebarHoverColor: readEnv('VITE_SIDEBAR_HOVER_COLOR'),
      successColor: readEnv('VITE_SUCCESS_COLOR'),
      warningColor: readEnv('VITE_WARNING_COLOR'),
      dangerColor: readEnv('VITE_DANGER_COLOR'),
      fontFamily: readEnv('VITE_FONT_FAMILY'),
      serifFontFamily: readEnv('VITE_SERIF_FONT_FAMILY'),
      monoFontFamily: readEnv('VITE_MONO_FONT_FAMILY'),
      radiusCard: readEnv('VITE_RADIUS_CARD'),
      radiusButton: readEnv('VITE_RADIUS_BUTTON'),
    },
    api: {
      baseUrl: readEnv('VITE_API_BASE_URL'),
    },
    locale: {
      currency: readEnv('VITE_CURRENCY'),
      locale: readEnv('VITE_LOCALE'),
      phoneCountryCode: readEnv('VITE_PHONE_COUNTRY_CODE'),
    },
    auth: {
      defaultEmail: readEnv('VITE_DEFAULT_LOGIN_EMAIL'),
      emailPlaceholder: readEnv('VITE_LOGIN_EMAIL_PLACEHOLDER'),
      demoCredentialsHint: readEnv('VITE_DEMO_CREDENTIALS_HINT'),
    },
    features: featureOverrides,
  };
}

export function getRuntimeConfigOverrides(): DeepPartial<AppConfig> | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.__APP_CONFIG__;
}
