import React, { createContext, useContext, useEffect, useState } from 'react';
import { UserSummary } from '@green-habit/shared-types';
import { apiFetch, clearTokens, getAccessToken, setTokens } from '../../shared/services/api';

interface AuthContextValue {
  user: UserSummary | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, city: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    if (!getAccessToken()) {
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch<{ user: UserSummary }>('/users/me');
      setUser(res.data?.user || null);
    } catch {
      clearTokens();
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await apiFetch<{ accessToken: string; refreshToken: string; user: UserSummary }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.data) {
      setTokens(res.data.accessToken, res.data.refreshToken);
      setUser(res.data.user);
    }
  };

  const register = async (name: string, email: string, password: string, city: string) => {
    const res = await apiFetch<{ accessToken: string; refreshToken: string; user: UserSummary }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, city }),
    });
    if (res.data) {
      setTokens(res.data.accessToken, res.data.refreshToken);
      setUser(res.data.user);
    }
  };

  const logout = () => {
    clearTokens();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
