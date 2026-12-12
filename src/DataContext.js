import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import * as storage from './storage';
import { getCachedPrices, syncPrices } from './priceSync';

const DataContext = createContext(null);

const EMPTY = {
  budget: null,
  receipts: [],
  subscriptions: [],
  priceAlerts: [],
  swaps: [],
  settings: null,
  profile: null,
  chat: [],
  prices: null,
  priceStatus: 'idle',
};

export function DataProvider({ children }) {
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [priceStatus, setPriceStatus] = useState('idle');

  const refresh = useCallback(async () => {
    try {
      const next = await storage.loadAll();
      setData(next);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    storage
      .loadAll()
      .then((next) => {
        if (cancelled) return;
        setData(next);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Refresh the official price table. Runs on every app start: it keeps the
   * cached snapshot when offline and only downloads when the cached day is old.
   */
  const refreshPrices = useCallback(async ({ force = false } = {}) => {
    setPriceStatus('syncing');
    try {
      const cached = await getCachedPrices();
      if (cached) setData((prev) => ({ ...prev, prices: cached }));

      const result = await syncPrices({ force });
      if (result.snapshot) {
        setData((prev) => ({ ...prev, prices: result.snapshot }));
      }
      setPriceStatus(result.status);
      return result;
    } catch {
      setPriceStatus('failed');
      return { status: 'failed', snapshot: null };
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    getCachedPrices().then((cached) => {
      if (cancelled || !cached) return;
      setData((prev) => ({ ...prev, prices: cached }));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const addReceipt = useCallback(async (receipt) => {
    const receipts = await storage.addReceipt(receipt);
    setData((prev) => ({ ...prev, receipts }));
    return receipts;
  }, []);

  const removeReceipt = useCallback(async (id) => {
    const receipts = await storage.deleteReceipt(id);
    setData((prev) => ({ ...prev, receipts }));
    return receipts;
  }, []);

  const updateBudget = useCallback(async (budget) => {
    const saved = await storage.saveBudget(budget);
    setData((prev) => ({ ...prev, budget: saved }));
    return saved;
  }, []);

  const toggleSubscription = useCallback(async (id) => {
    const subscriptions = await storage.toggleSubscription(id);
    setData((prev) => ({ ...prev, subscriptions }));
    return subscriptions;
  }, []);

  const toggleSwap = useCallback(async (id) => {
    const swaps = await storage.toggleSwapApplied(id);
    setData((prev) => ({ ...prev, swaps }));
    return swaps;
  }, []);

  const updateSettings = useCallback(async (patch) => {
    const current = await storage.getSettings();
    const saved = await storage.saveSettings({ ...current, ...patch });
    setData((prev) => ({ ...prev, settings: saved }));
    return saved;
  }, []);

  const updateProfile = useCallback(async (patch) => {
    const current = await storage.getProfile();
    const saved = await storage.saveProfile({ ...current, ...patch });
    setData((prev) => ({ ...prev, profile: saved }));
    return saved;
  }, []);

  const appendChat = useCallback(async (message) => {
    const chat = await storage.appendChat(message);
    setData((prev) => ({ ...prev, chat }));
    return chat;
  }, []);

  const resetData = useCallback(async () => {
    await storage.resetAllData();
    await refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({
      ...data,
      loading,
      error,
      priceStatus,
      refresh,
      refreshPrices,
      addReceipt,
      removeReceipt,
      updateBudget,
      toggleSubscription,
      toggleSwap,
      updateSettings,
      updateProfile,
      appendChat,
      resetData,
    }),
    [
      data,
      loading,
      error,
      priceStatus,
      refresh,
      refreshPrices,
      addReceipt,
      removeReceipt,
      updateBudget,
      toggleSubscription,
      toggleSwap,
      updateSettings,
      updateProfile,
      appendChat,
      resetData,
    ],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside <DataProvider>');
  return ctx;
}
