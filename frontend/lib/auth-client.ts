import { clearClientStorage, readClientStorage, writeClientStorage } from './format';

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
}

export function persistAuthSession(data: AuthTokenResponse, fallbackName?: string) {
  // Always clear prior taxpayer draft keys before binding the new authenticated user
  clearClientStorage(DRAFT_STORAGE_KEYS);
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

export function clearAuthSession() {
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

export function isFirebaseClientConfigured(): boolean {
  const requiredConfig = [
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  ];
  return requiredConfig.every((value) => Boolean(value?.trim()) && !value.includes('REPLACE_ME'));
}

export function formatFirebaseAuthError(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    const code = (err as { code: string }).code;
    switch (code) {
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return 'Google sign-in popup was closed before completing.';
      case 'auth/popup-blocked':
        return 'Your browser blocked the Google sign-in popup. Please allow popups for this site or use email login.';
      case 'auth/api-key-not-valid':
      case 'auth/invalid-api-key':
      case 'auth/configuration-not-found':
        return 'Google sign-in is not configured in this environment. Sign in with email and password instead.';
      case 'auth/operation-not-allowed':
        return 'Google sign-in is disabled for this Firebase project. Enable the Google provider in Firebase Authentication settings.';
      case 'auth/unauthorized-domain':
        return 'This domain is not authorized for Google sign-in. Use email and password or authorize the domain in Firebase.';
      case 'auth/network-request-failed':
        return 'Network error while contacting Google authentication. Check your internet connection.';
      default:
        break;
    }
  }
  return err instanceof Error ? err.message : 'Google sign-in failed. Please try again.';
}

/**
 * Sends an auth request to the configured API base URL, falling back to same-origin Prisma
 * Next.js route handlers only if the configured external backend is unreachable (network error).
 */
export async function fetchAuthEndpoint(path: string, init: RequestInit): Promise<Response> {
  const apiBase = getApiBaseUrl();
  if (!apiBase) {
    return fetch(path, init);
  }
  try {
    return await fetch(`${apiBase}${path}`, init);
  } catch (networkErr) {
    // Only fall back to same-origin Prisma auth endpoint when the separate backend server isn't reachable.
    try {
      return await fetch(path, init);
    } catch {
      throw networkErr;
    }
  }
}
