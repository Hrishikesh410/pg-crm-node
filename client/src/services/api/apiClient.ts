import axios from 'axios';
import { appConfig } from '@/config';
import { attachInterceptors } from './interceptors';

export const apiClient = axios.create({
  baseURL: appConfig.api.baseUrl,
  withCredentials: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  headers: {
    'Content-Type': 'application/json',
  },
});

attachInterceptors(apiClient);

export async function ensureCsrfToken(): Promise<void> {
  await apiClient.get('/auth/csrf');
}

export function buildApiUrl(path: string): string {
  const base = appConfig.api.baseUrl.replace(/\/$/, '');
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalized}`;
}

export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | { message?: string; errors?: Record<string, string> }
      | undefined;
    if (data?.errors) {
      return Object.entries(data.errors)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ');
    }
    if (data?.message) return data.message;
    return err.message || 'Request failed';
  }
  if (err instanceof Error) return err.message;
  return 'An unexpected error occurred';
}
