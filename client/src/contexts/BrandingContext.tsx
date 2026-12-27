import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { defaultAppConfig } from '@/config';
import { buildApiUrl } from '@/services/api';
import { applyThemeToDocument, defaultTheme, type ThemeBrandingConfig } from '@/themes';
import { useAppConfig } from './AppConfigContext';
import { useAuth } from './AuthContext';
import { useTheme } from './ThemeContext';
import { brandingService } from '@/features/branding/services/brandingService';
import type { TenantBranding, UpdateBrandingPayload } from '@/features/branding/types';

const BRANDING_CACHE_PREFIX = 'pg_crm_tenant_branding_v1_';

interface BrandingContextValue {
  branding: TenantBranding | null;
  brandingReady: boolean;
  needsOnboarding: boolean;
  canManageBranding: boolean;
  saveBranding: (payload: UpdateBrandingPayload) => Promise<TenantBranding>;
  uploadLogo: (file: File) => Promise<TenantBranding>;
  removeLogo: () => Promise<TenantBranding>;
  resetBranding: (resetOnboarding?: boolean) => Promise<TenantBranding>;
  refreshBranding: () => Promise<void>;
}

const BrandingContext = createContext<BrandingContextValue>({
  branding: null,
  brandingReady: true,
  needsOnboarding: false,
  canManageBranding: false,
  saveBranding: async () => {
    throw new Error('BrandingProvider not mounted');
  },
  uploadLogo: async () => {
    throw new Error('BrandingProvider not mounted');
  },
  removeLogo: async () => {
    throw new Error('BrandingProvider not mounted');
  },
  resetBranding: async () => {
    throw new Error('BrandingProvider not mounted');
  },
  refreshBranding: async () => {},
});

function clearAllCachedBranding() {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(BRANDING_CACHE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.sessionStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}

function writeCachedBranding(tenantId: number, branding: TenantBranding) {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    clearAllCachedBranding();
    window.sessionStorage.setItem(`${BRANDING_CACHE_PREFIX}${tenantId}`, JSON.stringify(branding));
  } catch {
    // Ignore storage errors
  }
}

function buildThemeConfigFromTenant(branding: TenantBranding): ThemeBrandingConfig {
  const cfg = branding.themeConfiguration || {};
  const isDefaultPreset = branding.themePreset === 'default' && !branding.hasCustomBranding;

  if (isDefaultPreset) {
    return { ...defaultTheme };
  }

  return {
    ...defaultTheme,
    primaryColor: branding.primaryColor || defaultTheme.primaryColor,
    primaryHoverColor: cfg.primaryHoverColor || defaultTheme.primaryHoverColor,
    secondaryColor: branding.secondaryColor || defaultTheme.secondaryColor,
    accentColor: branding.accentColor || defaultTheme.accentColor,
    backgroundColor: branding.backgroundColor || defaultTheme.backgroundColor,
    surfaceColor: branding.surfaceColor || defaultTheme.surfaceColor,
    borderColor: branding.borderColor || defaultTheme.borderColor,
    textColor: branding.textColor,
    mutedColor: branding.mutedColor,
    sidebarColor: branding.sidebarBackground || defaultTheme.sidebarColor,
    sidebarHoverColor: cfg.sidebarHoverColor || defaultTheme.sidebarHoverColor,
    sidebarTextColor: branding.sidebarText,
    sidebarTitleColor: cfg.sidebarTitleColor,
    sidebarBorderColor: cfg.sidebarBorderColor,
    sidebarMutedColor: cfg.sidebarMutedColor,
    surfaceMutedColor: cfg.surfaceMutedColor,
  };
}

export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { updateConfig, resetConfig } = useAppConfig();
  const { setDark } = useTheme();

  const [branding, setBranding] = useState<TenantBranding | null>(null);
  const [brandingReady, setBrandingReady] = useState(false);
  const appliedTenantRef = useRef<number | null>(null);

  const applyTenantBranding = useCallback(
    (next: TenantBranding) => {
      const themeBranding = buildThemeConfigFromTenant(next);

      // Apply CSS tokens & dark mode synchronously to prevent any branding flash
      applyThemeToDocument(themeBranding);
      if (next.hasCustomBranding || next.onboardingCompleted) {
        setDark(next.themeMode === 'dark');
      }

      const trimmedName = next.brandName?.trim() || defaultAppConfig.appName;
      const logoMark = trimmedName.charAt(0).toUpperCase() || defaultAppConfig.logoMark;
      const resolvedLogoUrl = next.logoUrl
        ? next.logoUrl.startsWith('/api/')
          ? buildApiUrl(next.logoUrl.replace(/^\/api/, ''))
          : next.logoUrl
        : null;

      updateConfig({
        appName: trimmedName,
        shortName: trimmedName,
        companyName: trimmedName,
        logo: resolvedLogoUrl || (next.hasCustomBranding ? '' : defaultAppConfig.logo),
        logoFull: resolvedLogoUrl || (next.hasCustomBranding ? '' : defaultAppConfig.logoFull),
        logoMark,
        branding: themeBranding,
      });

      writeCachedBranding(next.tenantId, next);
      appliedTenantRef.current = next.tenantId;
      setBranding(next);
    },
    [setDark, updateConfig]
  );

  // Use layout effect so branding tokens are applied before paint when user authenticates or logs out
  useLayoutEffect(() => {
    if (authLoading) {
      setBrandingReady(false);
      return;
    }

    if (!user) {
      // Logout or unauthenticated: immediately clear cached branding & restore defaults
      clearAllCachedBranding();
      appliedTenantRef.current = null;
      setBranding(null);
      resetConfig();
      applyThemeToDocument(defaultTheme);
      setBrandingReady(true);
      return;
    }

    if (user.branding) {
      applyTenantBranding(user.branding);
      setBrandingReady(true);
      return;
    }

    // Fallback if user payload did not embed branding (e.g. legacy mock)
    let cancelled = false;
    setBrandingReady(false);
    brandingService
      .fetchBranding()
      .then((fetched) => {
        if (!cancelled) {
          applyTenantBranding(fetched);
          setBrandingReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBrandingReady(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, user, applyTenantBranding, resetConfig]);

  // Keep document title in sync
  useEffect(() => {
    if (branding && branding.brandName && typeof document !== 'undefined') {
      document.title = `${branding.brandName} — ${defaultAppConfig.tagline}`;
    }
  }, [branding]);

  const refreshBranding = useCallback(async () => {
    if (!user) return;
    const latest = await brandingService.fetchBranding();
    applyTenantBranding(latest);
  }, [user, applyTenantBranding]);

  const saveBranding = useCallback(
    async (payload: UpdateBrandingPayload) => {
      const saved = await brandingService.saveBranding(payload);
      applyTenantBranding(saved);
      return saved;
    },
    [applyTenantBranding]
  );

  const uploadLogo = useCallback(
    async (file: File) => {
      const updated = await brandingService.uploadLogo(file);
      applyTenantBranding(updated);
      return updated;
    },
    [applyTenantBranding]
  );

  const removeLogo = useCallback(async () => {
    const updated = await brandingService.removeLogo();
    applyTenantBranding(updated);
    return updated;
  }, [applyTenantBranding]);

  const resetBranding = useCallback(
    async (resetOnboarding = false) => {
      const updated = await brandingService.resetBranding(resetOnboarding);
      applyTenantBranding(updated);
      if (!updated.hasCustomBranding) {
        setDark(false);
      }
      return updated;
    },
    [applyTenantBranding, setDark]
  );

  const canManageBranding = Boolean(user?.canManageBranding);
  const needsOnboarding = Boolean(
    user && canManageBranding && branding && branding.needsOnboarding && !branding.onboardingCompleted
  );

  const value = useMemo(
    () => ({
      branding,
      brandingReady,
      needsOnboarding,
      canManageBranding,
      saveBranding,
      uploadLogo,
      removeLogo,
      resetBranding,
      refreshBranding,
    }),
    [
      branding,
      brandingReady,
      needsOnboarding,
      canManageBranding,
      saveBranding,
      uploadLogo,
      removeLogo,
      resetBranding,
      refreshBranding,
    ]
  );

  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>;
}

export function useBranding() {
  return useContext(BrandingContext);
}
