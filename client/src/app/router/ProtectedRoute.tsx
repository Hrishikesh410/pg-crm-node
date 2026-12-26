import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth, useBranding } from '@/contexts';
import { LoadingState } from '@/components/ui';
import { MainLayout } from '@/components/layout';

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const { brandingReady, needsOnboarding } = useBranding();

  // Wait for both auth and tenant branding initialization to prevent any branding flash
  if (loading || (user && !brandingReady)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <LoadingState message="Preparing your workspace..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (needsOnboarding) {
    return <Navigate to="/onboarding/branding" replace />;
  }

  return <MainLayout />;
}
