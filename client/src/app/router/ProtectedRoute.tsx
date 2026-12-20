import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts';
import { LoadingState } from '@/components/ui';
import { MainLayout } from '@/components/layout';

export function ProtectedRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoadingState message="Checking session..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <MainLayout />;
}
