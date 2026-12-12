'use client';

import { useSyncExternalStore } from 'react';

const emptySubscribe = () => () => {};
const STORAGE_EVENT = 'taxva-storage';

function subscribeStorage(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener('storage', handler);
  window.addEventListener(STORAGE_EVENT, handler);
  return () => {
    window.removeEventListener('storage', handler);
    window.removeEventListener(STORAGE_EVENT, handler);
  };
}

/**
 * Hydration-safe client mount check. Always returns false on server/first hydration pass
 * and true immediately after mount to prevent React hydration mismatch errors.
 */
export function useMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

/**
 * Safely reads an item from localStorage only on the client.
 */
export function readClientStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeClientStorage(key: string, value: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
    window.dispatchEvent(new Event(STORAGE_EVENT));
  } catch {}
}

export function clearClientStorage(keys: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    for (const key of keys) {
      window.localStorage.removeItem(key);
    }
    window.dispatchEvent(new Event(STORAGE_EVENT));
  } catch {}
}

/**
 * Hydration-safe localStorage hook using React's useSyncExternalStore.
 * Renders serverFallback during SSR/hydration, then syncs to client localStorage without cascading effects.
 */
export function useStorageItem(key: string, serverFallback = ''): string {
  return useSyncExternalStore(
    subscribeStorage,
    () => readClientStorage(key) ?? serverFallback,
    () => serverFallback,
  );
}

export function formatINR(amount: number | undefined | null, decimals = 0): string {
  if (amount === undefined || amount === null || !Number.isFinite(amount)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(decimals === 0 ? Math.round(amount) : amount);
}

export function formatNumberIN(amount: number | undefined | null, decimals = 0): string {
  if (amount === undefined || amount === null || !Number.isFinite(amount)) return '—';
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(decimals === 0 ? Math.round(amount) : amount);
}
