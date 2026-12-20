import React from 'react';
import type { AppConfig, DeepPartial } from '@/config';
import { ErrorBoundary } from '@/components/shared';
import { AppProviders } from './providers/AppProviders';
import { AppRouter } from './router';

export interface AppProps {
  initialConfig?: DeepPartial<AppConfig>;
}

export default function App({ initialConfig }: AppProps = {}) {
  return (
    <ErrorBoundary>
      <AppProviders initialConfig={initialConfig}>
        <AppRouter />
      </AppProviders>
    </ErrorBoundary>
  );
}
