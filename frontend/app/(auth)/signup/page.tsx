'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { GoogleIdentityButton } from '@/components/GoogleIdentityButton';
import { AuthBrandPanel } from '@/components/AuthBrandPanel';
import { Alert, Button, Card, FormField, Input } from '@/components/ui';
import {
  clearAuthSession,
  extractApiError,
  fetchAuthEndpoint,
  getApiBaseUrl,
  persistAuthSession,
} from '@/lib/auth-client';
import { postAuthDestination } from '@/lib/auth-navigation';
import { readClientStorage } from '@/lib/format';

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

  const handleGoogleSignUp = async (idToken: string) => {
    setMethod('google');
    setError('');
    try {
      const loginResponse = await fetchAuthEndpoint('/api/auth/google', {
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
      setError(err instanceof Error ? err.message : 'Google sign-up failed. Please try again.');
    } finally {
      setMethod(null);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F5F7FA] text-[#092645]">
      <AuthBrandPanel />

      <main className="bg-grid-subtle flex flex-1 flex-col justify-between px-4 py-8 sm:px-8 lg:px-14 xl:px-20">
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

          <Card accent="navy" className="space-y-5 p-5 sm:p-7">
            {error && (
              <Alert variant="error" title="Registration unsuccessful">
                {error}
              </Alert>
            )}

            <GoogleIdentityButton text="signup_with" disabled={method !== null} onCredential={handleGoogleSignUp} onError={setError} />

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
