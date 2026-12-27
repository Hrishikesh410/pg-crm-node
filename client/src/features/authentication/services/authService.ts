import { apiClient, API_ENDPOINTS, ensureCsrfToken } from '@/services/api';
import type { TenantBranding } from '@/features/branding/types';

export interface OwnerUser {
  id: number;
  tenantId: number;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  canManageBranding: boolean;
  isDemoAccount?: boolean;
  branding?: TenantBranding;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  phone?: string;
  organizationName?: string;
  inviteCode?: string;
}

export interface AuthPublicConfig {
  registrationEnabled: boolean;
  inviteCodeRequired: boolean;
}

export const authService = {
  async fetchAuthConfig(): Promise<AuthPublicConfig> {
    const { data } = await apiClient.get<AuthPublicConfig>(API_ENDPOINTS.auth.config);
    return data;
  },
  async fetchCurrentUser(): Promise<OwnerUser> {
    await ensureCsrfToken();
    const { data } = await apiClient.get<OwnerUser>(API_ENDPOINTS.auth.me);
    return data;
  },

  async login(email: string, password: string): Promise<OwnerUser> {
    await ensureCsrfToken();
    const { data } = await apiClient.post<OwnerUser>(API_ENDPOINTS.auth.login, {
      email,
      password,
    });
    await ensureCsrfToken();
    return data;
  },

  async register(payload: RegisterPayload): Promise<OwnerUser> {
    await ensureCsrfToken();
    const { data } = await apiClient.post<OwnerUser>(API_ENDPOINTS.auth.register, payload);
    await ensureCsrfToken();
    return data;
  },

  async logout(): Promise<void> {
    await apiClient.post(API_ENDPOINTS.auth.logout);
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<string> {
    await ensureCsrfToken();
    const { data } = await apiClient.post<{ message: string }>(API_ENDPOINTS.auth.changePassword, {
      currentPassword,
      newPassword,
    });
    return data.message;
  },
};
