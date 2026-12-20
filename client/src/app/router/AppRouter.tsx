import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAppConfig } from '@/contexts';
import { LoadingState } from '@/components/ui';
import { ProtectedRoute } from './ProtectedRoute';
import { PROTECTED_ROUTES } from './routes';

const LoginPage = lazy(() =>
  import('@/features/authentication/pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);

export function AppRoutes() {
  const { isFeatureEnabled } = useAppConfig();
  const enabledRoutes = PROTECTED_ROUTES.filter((r) => isFeatureEnabled(r.feature));
  const fallbackPath = enabledRoutes[0]?.path ?? '/login';

  return (
    <Suspense fallback={<LoadingState message="Loading page..." />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          {enabledRoutes.map(({ path, element: PageComponent }) => (
            <Route key={path} path={path} element={<PageComponent />} />
          ))}
        </Route>
        <Route path="*" element={<Navigate to={fallbackPath} replace />} />
      </Routes>
    </Suspense>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
