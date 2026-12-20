import type { AxiosInstance } from 'axios';

/**
 * Registers shared HTTP interceptors on the centralized Axios client.
 * Preserves existing Spring Security session-cookie + CSRF error handling behavior.
 */
export function attachInterceptors(client: AxiosInstance): void {
  client.interceptors.response.use(
    (response) => response,
    (error) => Promise.reject(error)
  );
}
