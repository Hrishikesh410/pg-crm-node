import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  appConfig as initialResolvedConfig,
  isFeatureEnabled as checkFeatureEnabled,
  mergeAppConfig,
  type AppConfig,
  type DeepPartial,
  type FeatureFlagKey,
} from '@/config';
import { applyThemeToDocument } from '@/themes';

interface AppConfigContextValue {
  config: AppConfig;
  updateConfig: (overrides: DeepPartial<AppConfig>) => void;
  isFeatureEnabled: (feature: FeatureFlagKey) => boolean;
}

const AppConfigContext = createContext<AppConfigContextValue>({
  config: initialResolvedConfig,
  updateConfig: () => {},
  isFeatureEnabled: (feature) => checkFeatureEnabled(initialResolvedConfig.features, feature),
});

export function AppConfigProvider({
  children,
  initialConfig,
}: {
  children: React.ReactNode;
  initialConfig?: DeepPartial<AppConfig>;
}) {
  const [config, setConfig] = useState<AppConfig>(() =>
    initialConfig ? mergeAppConfig(initialResolvedConfig, initialConfig) : initialResolvedConfig
  );

  useEffect(() => {
    applyThemeToDocument(config.branding);
    if (typeof document !== 'undefined') {
      document.title = config.tagline
        ? `${config.appName} — ${config.tagline}`
        : config.appName;
    }
  }, [config]);

  const updateConfig = useCallback((overrides: DeepPartial<AppConfig>) => {
    setConfig((prev) => mergeAppConfig(prev, overrides));
  }, []);

  const isFeatureEnabled = useCallback(
    (feature: FeatureFlagKey) => checkFeatureEnabled(config.features, feature),
    [config.features]
  );

  const value = useMemo(
    () => ({ config, updateConfig, isFeatureEnabled }),
    [config, updateConfig, isFeatureEnabled]
  );

  return <AppConfigContext.Provider value={value}>{children}</AppConfigContext.Provider>;
}

export function useAppConfig() {
  return useContext(AppConfigContext);
}
