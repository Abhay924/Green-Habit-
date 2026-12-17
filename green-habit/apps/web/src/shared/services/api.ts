import { ApiResponse } from '@green-habit/shared-types';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

export function getAccessToken() {
  return localStorage.getItem('gh_access_token');
}

export function setTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem('gh_access_token', accessToken);
  localStorage.setItem('gh_refresh_token', refreshToken);
}

export function clearTokens() {
  localStorage.removeItem('gh_access_token');
  localStorage.removeItem('gh_refresh_token');
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const json = (await res.json()) as ApiResponse<T>;
  if (!res.ok || !json.success) {
    throw new Error(json.error?.message || `Request failed (${res.status})`);
  }
  return json;
}
