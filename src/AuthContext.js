import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import * as auth from './auth';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    auth
      .getSession()
      .then((session) => {
        if (!cancelled) setUser(session);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (credentials) => {
    const next = await auth.signIn(credentials);
    setUser(next);
    return next;
  }, []);

  const signUp = useCallback(async (details) => {
    const next = await auth.signUp(details);
    setUser(next);
    return next;
  }, []);

  const signOut = useCallback(async () => {
    await auth.signOut();
    setUser(null);
  }, []);

  const completeOnboarding = useCallback(async () => {
    const next = await auth.updateUser({ onboarded: true });
    setUser(next);
    return next;
  }, []);

  const value = useMemo(
    () => ({ user, loading, signIn, signUp, signOut, completeOnboarding }),
    [user, loading, signIn, signUp, signOut, completeOnboarding],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
