'use client';

type CacheEntry = {
  expiresAt: number;
  data: unknown;
};

const responseCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<unknown>>();
const MAX_CACHE_ENTRIES = 120;

function tokenScope(token: string): string {
  // Scope entries strictly to the active caller bearer token suffix so user switches never cross-pollinate
  return token ? token.slice(-16) : 'anon';
}

export function invalidatePrivateApiCache(prefix?: string): void {
  if (!prefix) {
    responseCache.clear();
    inFlightRequests.clear();
    return;
  }
  for (const key of responseCache.keys()) {
    if (key.includes(prefix)) {
      responseCache.delete(key);
    }
  }
  for (const key of inFlightRequests.keys()) {
    if (key.includes(prefix)) {
      inFlightRequests.delete(key);
    }
  }
}

/**
 * Deduplicates concurrent identical GET requests and caches non-public authenticated JSON
 * strictly in volatile browser memory scoped to the current session token.
 */
export async function cachedPrivateJsonFetch<T>(
  url: string,
  token: string,
  options?: {
    ttlMs?: number;
    timeoutMs?: number;
    signal?: AbortSignal;
    forceRefresh?: boolean;
  },
): Promise<T | null> {
  const ttlMs = options?.ttlMs ?? 15_000;
  const timeoutMs = options?.timeoutMs ?? 15_000;
  const key = `${tokenScope(token)}:${url}`;
  const now = Date.now();

  if (!options?.forceRefresh) {
    const cached = responseCache.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.data as T;
    }
    const existingFlight = inFlightRequests.get(key);
    if (existingFlight) {
      return (await existingFlight) as T | null;
    }
  }

  const runFetch = async (): Promise<T | null> => {
    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), timeoutMs);
    const parentSignal = options?.signal;
    const onParentAbort = () => timeoutController.abort();
    if (parentSignal) {
      if (parentSignal.aborted) {
        clearTimeout(timer);
        return null;
      }
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }

    try {
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        signal: timeoutController.signal,
      });
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as T;
      if (responseCache.size >= MAX_CACHE_ENTRIES) {
        const firstKey = responseCache.keys().next().value;
        if (firstKey) responseCache.delete(firstKey);
      }
      responseCache.set(key, { expiresAt: Date.now() + ttlMs, data });
      return data;
    } finally {
      clearTimeout(timer);
      if (parentSignal) {
        parentSignal.removeEventListener('abort', onParentAbort);
      }
      inFlightRequests.delete(key);
    }
  };

  const promise = runFetch();
  inFlightRequests.set(key, promise);
  return promise;
}
