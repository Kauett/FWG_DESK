import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import api, { getStoredTokens, setStoredTokens } from '@/lib/axios';
import { STORAGE_KEYS } from '@/lib/constants';
import type { AuthTokens, LoginPayload, RegisterPayload, User } from '@/types';

export interface AuthContextValue {
  user: User | null;
  tokens: AuthTokens | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (payload: LoginPayload) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  logout: () => Promise<void>;
  refreshToken: () => Promise<AuthTokens | null>;
  updateUser: (user: User) => void;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USER);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function setStoredUser(user: User | null) {
  if (!user) {
    localStorage.removeItem(STORAGE_KEYS.USER);
    return;
  }
  localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
}

function extractAuthPayload(raw: unknown): { user: User; tokens: AuthTokens } {
  const unwrapped =
    (raw as { data?: Record<string, unknown> })?.data ?? (raw as Record<string, unknown>);

  const accessToken = String(
    unwrapped.access_token ||
      unwrapped.access ||
      (unwrapped.tokens as Record<string, unknown> | undefined)?.access_token ||
      '',
  );
  const refreshToken = String(
    unwrapped.refresh_token ||
      unwrapped.refresh ||
      (unwrapped.tokens as Record<string, unknown> | undefined)?.refresh_token ||
      '',
  );

  const tokensObj: AuthTokens = {
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: (unwrapped.token_type as string | undefined) || 'Bearer',
    expires_in: (unwrapped.expires_in as number | undefined) || 3600,
  };

  const user = (unwrapped.user as User) || (unwrapped as unknown as User);
  return { user, tokens: tokensObj };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => getStoredUser());
  const [tokens, setTokens] = useState<AuthTokens | null>(() => getStoredTokens());
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const clearSession = useCallback(() => {
    setUser(null);
    setTokens(null);
    setStoredUser(null);
    setStoredTokens(null);
  }, []);

  const persistSession = useCallback((nextUser: User, nextTokens: AuthTokens) => {
    setUser(nextUser);
    setTokens(nextTokens);
    setStoredUser(nextUser);
    setStoredTokens(nextTokens);
  }, []);

  const refreshToken = useCallback(async (): Promise<AuthTokens | null> => {
    const currentTokens = getStoredTokens();
    if (!currentTokens?.refresh_token) {
      clearSession();
      return null;
    }

    try {
      const response = await api.post('/auth/refresh/', {
        refresh: currentTokens.refresh_token,
        refresh_token: currentTokens.refresh_token,
      });
      const payload = response.data?.data ?? response.data;
      const nextTokens: AuthTokens = {
        access_token: payload.access_token || payload.access,
        refresh_token: payload.refresh_token || payload.refresh || currentTokens.refresh_token,
        token_type: payload.token_type || 'Bearer',
        expires_in: payload.expires_in,
      };
      setTokens(nextTokens);
      setStoredTokens(nextTokens);
      return nextTokens;
    } catch {
      clearSession();
      return null;
    }
  }, [clearSession]);

  useEffect(() => {
    let isMounted = true;

    async function bootstrapSession() {
      const savedTokens = getStoredTokens();
      if (!savedTokens?.access_token) {
        if (isMounted) setIsLoading(false);
        return;
      }

      try {
        const response = await api.get('/auth/me/');
        const currentUser = (response.data?.data ?? response.data) as User;
        if (isMounted && currentUser) {
          setUser(currentUser);
          setStoredUser(currentUser);
        }
      } catch (error) {
        const status = (error as { response?: { status?: number } })?.response?.status;
        if (status === 401 || status === 403) {
          if (isMounted) clearSession();
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    bootstrapSession();

    return () => {
      isMounted = false;
    };
  }, [clearSession]);

  useEffect(() => {
    const handleTokenRefreshed = (event: Event) => {
      const customEvent = event as CustomEvent<AuthTokens>;
      if (customEvent.detail) {
        setTokens(customEvent.detail);
      }
    };

    const handleAuthExpired = () => {
      clearSession();
    };

    window.addEventListener('fwg:token-refreshed', handleTokenRefreshed);
    window.addEventListener('fwg:auth-expired', handleAuthExpired);

    return () => {
      window.removeEventListener('fwg:token-refreshed', handleTokenRefreshed);
      window.removeEventListener('fwg:auth-expired', handleAuthExpired);
    };
  }, [clearSession]);

  // Proactive background token refresh before expiration
  useEffect(() => {
    if (!tokens?.access_token || !tokens?.refresh_token || !tokens?.expires_in) {
      return;
    }

    const refreshDelayMs = Math.max((tokens.expires_in - 60) * 1000, 30_000);
    const timer = window.setTimeout(() => {
      void refreshToken();
    }, refreshDelayMs);

    return () => window.clearTimeout(timer);
  }, [tokens, refreshToken]);

  const login = useCallback(
    async (payload: LoginPayload): Promise<User> => {
      const response = await api.post('/auth/login/', payload);
      const { user: nextUser, tokens: nextTokens } = extractAuthPayload(response.data);
      persistSession(nextUser, nextTokens);
      return nextUser;
    },
    [persistSession],
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<User> => {
      const trimmedName = (payload.name || '').trim();
      const [firstName, ...restName] = trimmedName.split(/\s+/);
      const response = await api.post('/auth/register/', {
        ...payload,
        first_name: firstName || trimmedName,
        last_name: restName.join(' '),
        create_organization: true,
      });
      const { user: nextUser, tokens: nextTokens } = extractAuthPayload(response.data);
      persistSession(nextUser, nextTokens);
      return nextUser;
    },
    [persistSession],
  );

  const logout = useCallback(async () => {
    try {
      const currentTokens = getStoredTokens();
      if (currentTokens?.refresh_token) {
        await api.post('/auth/logout/', {
          refresh: currentTokens.refresh_token,
          refresh_token: currentTokens.refresh_token,
        });
      }
    } catch {
      // Ignore API errors during logout cleanup
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const updateUser = useCallback((updatedUser: User) => {
    setUser(updatedUser);
    setStoredUser(updatedUser);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      tokens,
      isAuthenticated: Boolean(user && tokens?.access_token),
      isLoading,
      login,
      register,
      logout,
      refreshToken,
      updateUser,
    }),
    [user, tokens, isLoading, login, register, logout, refreshToken, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
