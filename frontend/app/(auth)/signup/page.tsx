'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { Logo } from '@/components/Logo';
import { AuthBrandPanel } from '@/components/AuthBrandPanel';
import { Alert, Button, Card, FormField, Input } from '@/components/ui';
import {
  clearAuthSession,
  extractApiError,
  fetchAuthEndpoint,
  formatFirebaseAuthError,
  getApiBaseUrl,
  isFirebaseClientConfigured,
  persistAuthSession,
} from '@/lib/auth-client';
import { postAuthDestination } from '@/lib/auth-navigation';
import { readClientStorage } from '@/lib/format';
import { auth } from '@/lib/firebase';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignupPage() {
  const router = useRouter();

  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [method, setMethod] = useState<'email' | 'google' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const dest = postAuthDestination(new URLSearchParams(window.location.search).get('redirect'));
    router.prefetch(dest);

    const apiBase = getApiBaseUrl();
    if (apiBase) {
      fetch(`${apiBase}/health`, { method: 'GET' }).catch(() => {});
    }

    const existingToken = readClientStorage('access_token');
    if (!existingToken) return;

    const controller = new AbortController();
    fetchAuthEndpoint('/api/auth/me', {
      headers: { Authorization: `Bearer ${existingToken}` },
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        if (res.ok) {
          router.replace(dest);
        } else if (res.status === 401 || res.status === 403) {
          clearAuthSession();
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [router]);

  const getDestination = () =>
    postAuthDestination(new URLSearchParams(window.location.search).get('redirect'));

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = formData.full_name.trim();
    const cleanedEmail = formData.email.trim().toLowerCase();
    const passwordBytes = new TextEncoder().encode(formData.password).length;

    if (cleanedName.length < 2) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }
    if (!EMAIL_RE.test(cleanedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (passwordBytes > 72) {
      setError('Password must be 72 UTF-8 bytes or fewer.');
      return;
    }
    if (formData.password !== formData.confirm_password) {
      setError('Passwords do not match.');
      return;
    }

    setMethod('email');
    setError('');

    try {
      const registerResponse = await fetchAuthEndpoint('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: cleanedName,
          email: cleanedEmail,
          password: formData.password,
        }),
      });

      const registerPayload = await registerResponse.json().catch(() => null);
      if (!registerResponse.ok) {
        throw new Error(extractApiError(registerPayload, registerResponse.status, 'Failed to register account.'));
      }

      if (registerPayload?.access_token) {
        persistAuthSession(registerPayload, cleanedName);
        router.push(getDestination());
        return;
      }

      const loginResponse = await fetchAuthEndpoint('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          username: cleanedEmail,
          password: formData.password,
        }),
      });

      const loginData = await loginResponse.json().catch(() => null);
      if (loginResponse.ok && loginData?.access_token) {
        persistAuthSession(loginData, cleanedName);
        router.push(getDestination());
      } else {
        router.push(`/login?${new URLSearchParams({ registered: 'true', redirect: getDestination() })}`);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Registration failed. Verify the backend server is running and try again.',
      );
    } finally {
      setMethod(null);
    }
  };

  const handleGoogleSignUp = async () => {
    if (!isFirebaseClientConfigured()) {
      setError('Google Sign-Up requires Firebase web credentials in your environment. Create an account with email below.');
      return;
    }
    if (!getApiBaseUrl()) {
      setError('Google Sign-Up requires NEXT_PUBLIC_API_URL to point to the FastAPI backend.');
      return;
    }

    setMethod('google');
    setError('');
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const idToken = await result.user.getIdToken();
      const apiBase = getApiBaseUrl();

      const loginResponse = await fetch(`${apiBase}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_token: idToken }),
      });

      const payload = await loginResponse.json().catch(() => null);
      if (!loginResponse.ok) {
        throw new Error(extractApiError(payload, loginResponse.status, 'Failed to sign up with Google.'));
      }

      persistAuthSession(payload);
      router.push(getDestination());
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setMethod(null);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F5F7FA] text-[#092645]">
      <AuthBrandPanel />

      <main className="flex flex-1 flex-col justify-between px-4 py-8 sm:px-8 lg:px-14 xl:px-20">
        <div className="flex items-center justify-between">
          <div className="lg:hidden">
            <Logo size="sm" />
          </div>
          <Link
            href="/"
            className="ml-auto inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#092645]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </div>

        <div className="mx-auto my-8 w-full max-w-[440px]">
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-wider text-[#9A4A07]">Get started free</p>
            <h1 className="mt-1 font-heading text-2xl font-extrabold tracking-tight text-[#092645] sm:text-3xl">
              Create your account
            </h1>
            <p className="mt-1.5 text-sm text-[#475569]">
              Already have an account?{' '}
              <Link href="/login" className="font-semibold text-[#092645] underline-offset-4 hover:underline">
                Log in
              </Link>
            </p>
          </div>

          <Card className="space-y-5 p-6 sm:p-7">
            {error && (
              <Alert variant="error" title="Registration unsuccessful">
                {error}
              </Alert>
            )}

            <button
              type="button"
              disabled={method !== null}
              onClick={handleGoogleSignUp}
              className="flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-3 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#092645] shadow-2xs transition-colors hover:bg-[#F5F7FA] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span>{method === 'google' ? 'Creating account…' : 'Sign up with Google'}</span>
            </button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#E2E8F0]" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-white px-3 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Or with email
                </span>
              </div>
            </div>

            <form className="space-y-4" noValidate onSubmit={handleSubmit}>
              <FormField label="Full Name" htmlFor="full_name" required>
                <Input
                  id="full_name"
                  name="full_name"
                  type="text"
                  autoComplete="name"
                  required
                  value={formData.full_name}
                  onChange={handleChange}
                  placeholder="Aarav Sharma"
                />
              </FormField>

              <FormField label="Email address" htmlFor="email" required>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="name@example.com"
                />
              </FormField>

              <FormField label="Password" htmlFor="password" hint="Use 8–72 characters." required>
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Minimum 8 characters"
                  trailingElement={
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="grid size-9 cursor-pointer place-items-center rounded-md text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#092645]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  }
                />
              </FormField>

              <FormField label="Confirm Password" htmlFor="confirm_password" required>
                <Input
                  id="confirm_password"
                  name="confirm_password"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={formData.confirm_password}
                  onChange={handleChange}
                  placeholder="Re-enter your password"
                  trailingElement={
                    <button
                      type="button"
                      onClick={() => setShowConfirm((prev) => !prev)}
                      aria-label={showConfirm ? 'Hide confirmation password' : 'Show confirmation password'}
                      className="grid size-9 cursor-pointer place-items-center rounded-md text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#092645]"
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  }
                />
              </FormField>

              <Button
                type="submit"
                variant="primary"
                loading={method === 'email'}
                loadingText="Creating account…"
                disabled={method !== null}
                className="w-full"
              >
                <span>Create Account</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>
          </Card>

          <p className="mt-4 text-center text-xs leading-relaxed text-[#64748B]">
            By creating an account, you agree to TAXVA&apos;s{' '}
            <Link href="/terms" className="font-semibold text-[#092645] underline">
              Terms
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="font-semibold text-[#092645] underline">
              Privacy Policy
            </Link>
            .
          </p>
        </div>

        <p className="text-center text-xs text-[#64748B] lg:text-left">
          Protected by encrypted HTTPS transport &amp; JWT session authentication.
        </p>
      </main>
    </div>
  );
}
