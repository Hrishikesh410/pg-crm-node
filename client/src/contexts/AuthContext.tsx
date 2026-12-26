import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  authService,
  type OwnerUser,
  type RegisterPayload,
} from '@/features/authentication/services/authService';

export type { OwnerUser, RegisterPayload };

interface AuthContextValue {
  user: OwnerUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<OwnerUser>;
  register: (payload: RegisterPayload) => Promise<OwnerUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<OwnerUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      const data = await authService.fetchCurrentUser();
      setUser(data);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const login = async (email: string, password: string) => {
    const data = await authService.login(email, password);
    setUser(data);
    return data;
  };

  const register = async (payload: RegisterPayload) => {
    const data = await authService.register(payload);
    setUser(data);
    return data;
  };

  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
