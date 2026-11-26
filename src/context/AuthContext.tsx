import React, { createContext, useCallback, useContext, useState } from 'react';
import { api, setApiToken } from '../services/api';
import type { AuthUser, UserRole } from '../types';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  selectedIndustryId: string;
  setSelectedIndustryId: (id: string) => void;
  industryVersion: number;
  refreshIndustries: () => void;
  login: (identifier: string, password: string) => Promise<void>;
  register: (payload: {
    username: string;
    name: string;
    email?: string;
    employerCode?: string;
    password: string;
    role: UserRole;
    department: string;
  }) => Promise<void>;
  demoLogin: (role: UserRole) => Promise<void>;
  logout: () => void;
  toasts: ToastItem[];
  notify: (type: ToastItem['type'], message: string) => void;
  dismissToast: (id: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [selectedIndustryId, setSelectedIndustryId] = useState<string>('all');
  const [industryVersion, setIndustryVersion] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const refreshIndustries = useCallback(() => {
    setIndustryVersion((v) => v + 1);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastItem['type'], message: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, message }]);
      setTimeout(() => dismissToast(id), 4500);
    },
    [dismissToast]
  );

  const establishSession = useCallback((nextToken: string, nextUser: AuthUser) => {
    setApiToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const login = useCallback(
    async (identifier: string, password: string) => {
      const res = await api.post<{ token: string; user: AuthUser }>('/api/auth/login', {
        identifier,
        password,
      });
      establishSession(res.data.token, res.data.user);
      notify('success', `Signed in as ${res.data.user.name}`);
    },
    [establishSession, notify]
  );

  const register = useCallback(
    async (payload: {
      username: string;
      name: string;
      email?: string;
      employerCode?: string;
      password: string;
      role: UserRole;
      department: string;
    }) => {
      const res = await api.post<{ token: string; user: AuthUser }>('/api/auth/register', payload);
      establishSession(res.data.token, res.data.user);
      notify('success', `Account created for ${res.data.user.username || res.data.user.name}`);
    },
    [establishSession, notify]
  );

  const demoLogin = useCallback(
    async (role: UserRole) => {
      const res = await api.post<{ token: string; user: AuthUser }>('/api/auth/demo-login', { role });
      establishSession(res.data.token, res.data.user);
      notify('success', `Entered workspace as ${res.data.user.role}`);
    },
    [establishSession, notify]
  );

  const logout = useCallback(() => {
    setApiToken(null);
    setToken(null);
    setUser(null);
    setSelectedIndustryId('all');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        selectedIndustryId,
        setSelectedIndustryId,
        industryVersion,
        refreshIndustries,
        login,
        register,
        demoLogin,
        logout,
        toasts,
        notify,
        dismissToast,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
