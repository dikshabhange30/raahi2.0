import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import apiClient from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchMe = useCallback(async () => {
    const token = localStorage.getItem('raahi_access_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const res = await apiClient.get('/users/me');
      setUser(res.data);
    } catch {
      localStorage.removeItem('raahi_access_token');
      localStorage.removeItem('raahi_refresh_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  const setSessionTokens = async (accessToken, refreshToken) => {
    localStorage.setItem('raahi_access_token', accessToken);
    localStorage.setItem('raahi_refresh_token', refreshToken);
    await fetchMe();
  };

  const login = async (email, password) => {
    const res = await apiClient.post('/auth/login', { email, password });
    await setSessionTokens(res.data.access_token, res.data.refresh_token);
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem('raahi_refresh_token');
    try {
      if (refreshToken) {
        await apiClient.post('/auth/logout', { refresh_token: refreshToken });
      }
    } finally {
      localStorage.removeItem('raahi_access_token');
      localStorage.removeItem('raahi_refresh_token');
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        setSessionTokens,
        logout,
        refreshUser: fetchMe,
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