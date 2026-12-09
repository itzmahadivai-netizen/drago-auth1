import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { UserRole } from '@/src/types';

export interface AuthUser {
  id: string;
  username: string;
  email: string | null;
  role: UserRole;
  permissions: string[];
  mustChangePassword: boolean;
  expiresAt?: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  loading: boolean;
  needsInitialOwner: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (input: {
    username: string;
    email: string;
    password: string;
  }) => Promise<{ recoveryCodes: string[] }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<string | null>;
  apiFetch: <T = unknown>(url: string, init?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsInitialOwner, setNeedsInitialOwner] = useState(false);
  const tokenRef = useRef<string | null>(null);

  const setAuthState = useCallback((nextToken: string | null, nextUser: AuthUser | null) => {
    tokenRef.current = nextToken;
    setAccessToken(nextToken);
    setUser(nextUser);
  }, []);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        setAuthState(null, null);
        return null;
      }
      const data = await res.json();
      setAuthState(data.accessToken, data.user);
      return data.accessToken as string;
    } catch {
      setAuthState(null, null);
      return null;
    }
  }, [setAuthState]);

  const checkSetupStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/setup-status');
      if (res.ok) {
        const data = await res.json();
        setNeedsInitialOwner(Boolean(data.needsInitialOwner));
      }
    } catch {
      // Ignore network errors during initial probe
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await Promise.all([refreshSession(), checkSetupStatus()]);
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [refreshSession, checkSetupStatus]);

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Login failed.');
      }
      setAuthState(data.accessToken, data.user);
      setNeedsInitialOwner(false);
    },
    [setAuthState]
  );

  const register = useCallback(
    async (input: { username: string; email: string; password: string }) => {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(input),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Registration failed.');
      }
      setAuthState(data.accessToken, data.user);
      setNeedsInitialOwner(false);
      return { recoveryCodes: (data.recoveryCodes as string[]) || [] };
    },
    [setAuthState]
  );

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      setAuthState(null, null);
    }
  }, [setAuthState]);

  const apiFetch = useCallback(
    async <T = unknown,>(url: string, init: RequestInit = {}): Promise<T> => {
      const execute = async (token: string | null) => {
        const headers = new Headers(init.headers);
        if (token) headers.set('Authorization', `Bearer ${token}`);
        if (init.body && !headers.has('Content-Type')) {
          headers.set('Content-Type', 'application/json');
        }
        return fetch(url, {
          ...init,
          headers,
          credentials: 'include',
        });
      };

      let res = await execute(tokenRef.current);
      if (res.status === 401) {
        const refreshed = await refreshSession();
        if (refreshed) {
          res = await execute(refreshed);
        }
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [refreshSession]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        loading,
        needsInitialOwner,
        login,
        register,
        logout,
        refreshSession,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
