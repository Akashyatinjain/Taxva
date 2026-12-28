import { clearClientStorage, readClientStorage, writeClientStorage } from './format';
import { invalidatePrivateApiCache } from './request-cache';

export const DRAFT_STORAGE_KEYS = [
  'verified_pan',
  'verified_name',
  'parsedTaxData',
  'taxva_simulated_filing',
  'is_simulated_filing',
  'last_payment_txnid',
  'taxva_ack_number',
];

export interface AuthUserPayload {
  id?: number;
  email?: string | null;
  full_name?: string | null;
  role?: string | null;
  auth_provider?: string | null;
  is_active?: boolean;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type?: string;
  user?: AuthUserPayload | null;
}

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  if (configured !== undefined) {
    return configured.trim().replace(/\/+$/, '');
  }
  return process.env.NODE_ENV === 'development' ? 'http://localhost:8000' : '';
}

export function getAuthToken(): string | null {
  return readClientStorage('access_token') || readClientStorage('token');
}

export function clearDraftStorage() {
  clearClientStorage(DRAFT_STORAGE_KEYS);
  invalidatePrivateApiCache();
}

export function persistAuthSession(data: AuthTokenResponse, fallbackName?: string) {
  // Always clear prior taxpayer draft keys before binding the new authenticated user
  clearClientStorage(DRAFT_STORAGE_KEYS);
  invalidatePrivateApiCache();
  writeClientStorage('access_token', data.access_token);
  const name = data.user?.full_name?.trim() || fallbackName?.trim();
  if (name) {
    writeClientStorage('account_name', name);
    writeClientStorage('verified_name', name);
  }
  if (data.user?.email) {
    writeClientStorage('user_email', data.user.email);
  }
}

export function updateStoredAccessToken(accessToken: string) {
  writeClientStorage('access_token', accessToken);
  invalidatePrivateApiCache();
}

export function clearAuthSession() {
  invalidatePrivateApiCache();
  clearClientStorage([
    'access_token',
    'token',
    'nex_token',
    'account_name',
    'user_email',
    'taxva_selected_ay',
    ...DRAFT_STORAGE_KEYS,
  ]);
}

export function extractApiError(payload: unknown, status: number, fallback: string): string {
  if (status === 429) {
    return 'Too many attempts in a short time. Please wait a minute and try again.';
  }
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    if (typeof record.detail === 'string' && record.detail.trim()) {
      return record.detail;
    }
    if (Array.isArray(record.detail) && record.detail.length > 0) {
      const first = record.detail[0] as Record<string, unknown> | undefined;
      if (first && typeof first.msg === 'string') {
        return first.msg;
      }
    }
    if (typeof record.error === 'string' && record.error.trim()) {
      return record.error;
    }
    if (typeof record.message === 'string' && record.message.trim()) {
      return record.message;
    }
  }
  return fallback;
}

/**
 * Sends an auth request to the configured API base URL, falling back to same-origin Prisma
 * Next.js route handlers only when the external backend is unreachable or returns 503 (e.g.
 * Google OAuth config not yet set on the backend host while configured on Next.js).
 */
export async function fetchAuthEndpoint(path: string, init: RequestInit): Promise<Response> {
  const apiBase = getApiBaseUrl();
  if (!apiBase) {
    return fetch(path, init);
  }
  try {
    const res = await fetch(`${apiBase}${path}`, init);
    if (res.status === 503) {
      const sameOrigin = await fetch(path, init).catch(() => null);
      if (sameOrigin && sameOrigin.status !== 503) {
        return sameOrigin;
      }
    }
    return res;
  } catch (networkErr) {
    // Only fall back to same-origin Prisma auth endpoint when the separate backend server isn't reachable.
    try {
      return await fetch(path, init);
    } catch {
      throw networkErr;
    }
  }
}
