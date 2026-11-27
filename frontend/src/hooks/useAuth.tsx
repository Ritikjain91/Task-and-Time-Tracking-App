'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, getStoredToken, setStoredToken, timeLogsApi } from '@/lib/api';
import type { TimeLog, User } from '@/types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  activeTimer: TimeLog | null;
  refreshSession: () => Promise<void>;
  refreshActiveTimer: () => Promise<TimeLog | null>;
  setActiveTimer: React.Dispatch<React.SetStateAction<TimeLog | null>>;
  login: (email: string, password: string) => Promise<User>;
  signup: (name: string, email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTimer, setActiveTimer] = useState<TimeLog | null>(null);

  const refreshActiveTimer = useCallback(async (): Promise<TimeLog | null> => {
    try {
      const { activeTimeLog } = await timeLogsApi.getActive();
      setActiveTimer(activeTimeLog);
      return activeTimeLog;
    } catch {
      return null;
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const { user: currentUser } = await authApi.me();
      setUser(currentUser);
      await refreshActiveTimer();
    } catch {
      if (getStoredToken()) {
        setStoredToken(null);
      }
      setUser(null);
      setActiveTimer(null);
    } finally {
      setLoading(false);
    }
  }, [refreshActiveTimer]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const { user: loggedInUser } = await authApi.login({ email, password });
      setUser(loggedInUser);
      await refreshActiveTimer();
      return loggedInUser;
    },
    [refreshActiveTimer]
  );

  const signup = useCallback(async (name: string, email: string, password: string) => {
    const { user: newUser } = await authApi.signup({ name, email, password });
    setUser(newUser);
    setActiveTimer(null);
    return newUser;
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
    setActiveTimer(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        activeTimer,
        refreshSession,
        refreshActiveTimer,
        setActiveTimer,
        login,
        signup,
        logout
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
