import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { STORAGE_KEYS } from '@/lib/constants';
import type { AuthTokens } from '@/types';

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

interface FailedQueueItem {
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let isRefreshing = false;
let failedQueue: FailedQueueItem[] = [];

function processQueue(error: unknown, token: string | null = null) {
  failedQueue.forEach((promise) => {
    if (error || !token) {
      promise.reject(error);
    } else {
      promise.resolve(token);
    }
  });
  failedQueue = [];
}

export function getStoredTokens(): AuthTokens | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TOKENS);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthTokens;
    return parsed?.access_token ? parsed : null;
  } catch {
    return null;
  }
}

export function setStoredTokens(tokens: AuthTokens | null) {
  if (!tokens) {
    localStorage.removeItem(STORAGE_KEYS.TOKENS);
    return;
  }
  localStorage.setItem(STORAGE_KEYS.TOKENS, JSON.stringify(tokens));
}

api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (config.url) {
      const [path, query] = config.url.split('?');
      if (!path.endsWith('/') && !path.includes('.')) {
        config.url = query !== undefined ? `${path}/?${query}` : `${path}/`;
      }
    }
    const tokens = getStoredTokens();
    if (tokens?.access_token) {
      config.headers.Authorization = `Bearer ${tokens.access_token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;

    if (!originalRequest || error.response?.status !== 401) {
      return Promise.reject(error);
    }

    const requestUrl = originalRequest.url || '';
    const isAuthEndpoint =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/refresh');

    if (isAuthEndpoint || originalRequest._retry) {
      return Promise.reject(error);
    }

    const storedTokens = getStoredTokens();
    if (!storedTokens?.refresh_token) {
      setStoredTokens(null);
      localStorage.removeItem(STORAGE_KEYS.USER);
      window.dispatchEvent(new CustomEvent('fwg:auth-expired'));
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise<string>((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then((newAccessToken) => {
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      });
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const refreshResponse = await axios.post(`${API_BASE_URL}/auth/refresh/`, {
        refresh: storedTokens.refresh_token,
        refresh_token: storedTokens.refresh_token,
      });

      const payload = refreshResponse.data?.data ?? refreshResponse.data;
      const newTokens: AuthTokens = {
        access_token: payload.access_token || payload.access,
        refresh_token: payload.refresh_token || payload.refresh || storedTokens.refresh_token,
        token_type: payload.token_type || 'Bearer',
        expires_in: payload.expires_in,
      };

      setStoredTokens(newTokens);
      window.dispatchEvent(new CustomEvent('fwg:token-refreshed', { detail: newTokens }));
      processQueue(null, newTokens.access_token);

      originalRequest.headers.Authorization = `Bearer ${newTokens.access_token}`;
      return api(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError, null);
      setStoredTokens(null);
      localStorage.removeItem(STORAGE_KEYS.USER);
      window.dispatchEvent(new CustomEvent('fwg:auth-expired'));
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  },
);

export default api;
