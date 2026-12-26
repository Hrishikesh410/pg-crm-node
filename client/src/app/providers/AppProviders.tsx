import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AppConfig, DeepPartial } from '@/config';
import { AppConfigProvider, AuthProvider, BrandingProvider, ThemeProvider } from '@/contexts';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

export interface AppProvidersProps {
  children: React.ReactNode;
  initialConfig?: DeepPartial<AppConfig>;
}

export function AppProviders({ children, initialConfig }: AppProvidersProps) {
  return (
    <AppConfigProvider initialConfig={initialConfig}>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <BrandingProvider>{children}</BrandingProvider>
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </AppConfigProvider>
  );
}
