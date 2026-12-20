import { apiClient, API_ENDPOINTS, ensureCsrfToken } from '@/services/api';

export interface OwnerUser {
  id: number;
  name: string;
  email: string;
  phone?: string;
}

export const authService = {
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
