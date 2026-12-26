import { apiClient, API_ENDPOINTS, ensureCsrfToken } from '@/services/api';
import type { TeamMember, TenantBranding, UpdateBrandingPayload } from '../types';

export const brandingService = {
  async fetchBranding(): Promise<TenantBranding> {
    const { data } = await apiClient.get<TenantBranding>(API_ENDPOINTS.branding.root);
    return data;
  },

  async saveBranding(payload: UpdateBrandingPayload): Promise<TenantBranding> {
    await ensureCsrfToken();
    const { data } = await apiClient.put<TenantBranding>(API_ENDPOINTS.branding.root, payload);
    return data;
  },

  async uploadLogo(file: File): Promise<TenantBranding> {
    await ensureCsrfToken();
    const formData = new FormData();
    formData.append('logo', file);
    const { data } = await apiClient.post<TenantBranding>(API_ENDPOINTS.branding.logo, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  async removeLogo(): Promise<TenantBranding> {
    await ensureCsrfToken();
    const { data } = await apiClient.delete<TenantBranding>(API_ENDPOINTS.branding.logo);
    return data;
  },

  async resetBranding(resetOnboarding = false): Promise<TenantBranding> {
    await ensureCsrfToken();
    const { data } = await apiClient.post<TenantBranding>(API_ENDPOINTS.branding.reset, {
      resetOnboarding,
    });
    return data;
  },

  async listTeamMembers(): Promise<TeamMember[]> {
    const { data } = await apiClient.get<TeamMember[]>(API_ENDPOINTS.auth.team);
    return data;
  },

  async createTeamMember(payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    role: 'STAFF' | 'WARDEN' | 'MANAGER' | 'ADMIN';
  }): Promise<TeamMember> {
    await ensureCsrfToken();
    const { data } = await apiClient.post<TeamMember>(API_ENDPOINTS.auth.team, payload);
    return data;
  },
};
