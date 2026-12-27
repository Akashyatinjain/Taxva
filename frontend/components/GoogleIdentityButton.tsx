'use client';

import { useEffect, useRef, useState } from 'react';
import { getApiBaseUrl } from '@/lib/auth-client';

type GoogleCredentialResponse = { credential?: string };
type GoogleButtonText = 'signin_with' | 'signup_with';

type GoogleIdOptions = {
  client_id: string;
  callback: (response: GoogleCredentialResponse) => void;
  auto_select?: boolean;
};

type GoogleButtonOptions = {
  type: 'standard';
  theme: 'outline';
  size: 'large';
  text: GoogleButtonText;
  shape: 'rectangular';
  width: number;
  logo_alignment: 'left';
};

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (options: GoogleIdOptions) => void;
          renderButton: (parent: HTMLElement, options: GoogleButtonOptions) => void;
        };
      };
    };
  }
}

type Props = {
  text: GoogleButtonText;
  disabled?: boolean;
  onCredential: (credential: string) => void | Promise<void>;
  onError: (message: string) => void;
};

const GOOGLE_SCRIPT_ID = 'google-identity-services';

function isValidGoogleClientId(cid: string | undefined | null): cid is string {
  const trimmed = (cid || '').trim();
  return Boolean(trimmed && !trimmed.includes('REPLACE_ME'));
}

export function GoogleIdentityButton({ text, disabled = false, onCredential, onError }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  const disabledRef = useRef(disabled);

  const buildTimeClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || '';
  const [runtimeClientId, setRuntimeClientId] = useState<string>('');
  const [configChecked, setConfigChecked] = useState<boolean>(isValidGoogleClientId(buildTimeClientId));

  const activeClientId = isValidGoogleClientId(buildTimeClientId) ? buildTimeClientId : runtimeClientId;

  useEffect(() => {
    onCredentialRef.current = onCredential;
    onErrorRef.current = onError;
    disabledRef.current = disabled;
  });

  useEffect(() => {
    if (isValidGoogleClientId(buildTimeClientId)) return;

    const controller = new AbortController();
    const discoverConfig = async () => {
      const apiBase = getApiBaseUrl();
      const endpoints = [
        ...(apiBase ? [`${apiBase}/api/auth/google/config`] : []),
        '/api/auth/google',
      ];
      for (const url of endpoints) {
        try {
          const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
          if (!res.ok) continue;
          const data = (await res.json().catch(() => null)) as { enabled?: boolean; client_id?: string | null } | null;
          if (!controller.signal.aborted && data?.enabled && isValidGoogleClientId(data.client_id)) {
            setRuntimeClientId(data.client_id);
            setConfigChecked(true);
            return;
          }
        } catch {
          // Try next endpoint cleanly
        }
      }
      if (!controller.signal.aborted) {
        setConfigChecked(true);
      }
    };
    void discoverConfig();
    return () => controller.abort();
  }, [buildTimeClientId]);

  useEffect(() => {
    if (!isValidGoogleClientId(activeClientId)) {
      return;
    }

    let cancelled = false;
    const renderGoogleButton = () => {
      const googleId = window.google?.accounts?.id;
      const container = containerRef.current;
      if (cancelled || !googleId || !container) return;

      const measuredWidth = Math.max(
        220,
        Math.min(400, container.clientWidth || window.innerWidth - 64),
      );

      googleId.initialize({
        client_id: activeClientId,
        callback: (response) => {
          if (disabledRef.current) return;
          if (!response.credential) {
            onErrorRef.current('Google did not return an ID token. Please try again.');
            return;
          }
          void onCredentialRef.current(response.credential);
        },
      });
      container.replaceChildren();
      googleId.renderButton(container, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text,
        shape: 'rectangular',
        width: measuredWidth,
        logo_alignment: 'left',
      });
    };

    if (window.google?.accounts?.id) {
      renderGoogleButton();
    } else {
      let script = document.getElementById(GOOGLE_SCRIPT_ID) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement('script');
        script.id = GOOGLE_SCRIPT_ID;
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      const onErrorScript = () => {
        if (!cancelled) onErrorRef.current('Could not load Google sign-in. Check your connection and try again.');
      };
      script.addEventListener('load', renderGoogleButton);
      script.addEventListener('error', onErrorScript);
      if (script.dataset.loaded === 'true') renderGoogleButton();
      script.addEventListener('load', () => { if (script) script.dataset.loaded = 'true'; }, { once: true });

      return () => {
        cancelled = true;
        script?.removeEventListener('load', renderGoogleButton);
        script?.removeEventListener('error', onErrorScript);
      };
    }

    const container = containerRef.current;
    let observer: ResizeObserver | undefined;
    if (container && typeof ResizeObserver !== 'undefined') {
      let lastBucket = Math.round(container.clientWidth / 24);
      observer = new ResizeObserver((entries) => {
        const w = entries[0]?.contentRect.width ?? 0;
        const bucket = Math.round(w / 24);
        if (w >= 200 && bucket !== lastBucket && window.google?.accounts?.id) {
          lastBucket = bucket;
          renderGoogleButton();
        }
      });
      observer.observe(container);
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [activeClientId, text]);

  const notConfigured = configChecked && !isValidGoogleClientId(activeClientId);

  return (
    <div className="w-full max-w-full space-y-2 overflow-hidden">
      {notConfigured && (
        <div className="space-y-1.5">
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="flex min-h-[44px] w-full cursor-not-allowed items-center justify-center gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-sm font-semibold text-[#64748B] opacity-75"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>{text === 'signup_with' ? 'Sign up with Google' : 'Continue with Google'}</span>
          </button>
          <p className="text-center text-[11px] text-[#64748B]">
            Add your Google OAuth Web Client ID (<code className="font-mono">GOOGLE_CLIENT_ID</code> &amp;{' '}
            <code className="font-mono">NEXT_PUBLIC_GOOGLE_CLIENT_ID</code>) to enable Google Sign-In.
          </p>
        </div>
      )}
      <div ref={containerRef} className={disabled ? 'pointer-events-none w-full opacity-50' : 'w-full'} />
    </div>
  );
}
