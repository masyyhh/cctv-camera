import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useIsAuthenticated, useMsal } from '@azure/msal-react';
import { api, ApiError, type UserSummary } from '../api/client';

export const isDevBypassEnabled =
  import.meta.env.DEV && import.meta.env.VITE_DEV_AUTH_BYPASS === 'true';

interface AuthContextValue {
  user: UserSummary | null;
  authorizedProperties: Array<{ id: string; code: string; name: string }>;
  loading: boolean;
  error: string | null;
  devAuthenticated: boolean;
  loginAsDev: (token: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { instance } = useMsal();
  const isAuthenticated = useIsAuthenticated();
  const [user, setUser] = useState<UserSummary | null>(null);
  const [authorizedProperties, setAuthorizedProperties] = useState<
    Array<{ id: string; code: string; name: string }>
  >([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(() =>
    isDevBypassEnabled ? sessionStorage.getItem('dev_auth_token') : null,
  );

  const devAuthenticated = Boolean(isDevBypassEnabled && devToken);

  const refreshProfile = useCallback(async () => {
    if (!isAuthenticated && !devAuthenticated) {
      setUser(null);
      setAuthorizedProperties([]);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await api.getMe();
      setUser(data.user);
      setAuthorizedProperties(data.authorizedProperties);
    } catch (err) {
      setUser(null);
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to verify your account with the server.');
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, devAuthenticated]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const loginAsDev = useCallback(async (token: string) => {
    if (!isDevBypassEnabled) return;
    sessionStorage.setItem('dev_auth_token', token);
    setDevToken(token);
  }, []);

  const logout = useCallback(async () => {
    setUser(null);
    setAuthorizedProperties([]);
    if (devAuthenticated) {
      sessionStorage.removeItem('dev_auth_token');
      setDevToken(null);
      return;
    }
    await instance.logoutRedirect();
  }, [instance, devAuthenticated]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authorizedProperties,
        loading,
        error,
        devAuthenticated,
        loginAsDev,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
