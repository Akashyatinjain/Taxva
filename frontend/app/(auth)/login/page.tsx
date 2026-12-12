'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff, HelpCircle } from 'lucide-react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { Logo } from '@/components/Logo';
import { AuthBrandPanel } from '@/components/AuthBrandPanel';
import { Alert, Button, Card, FormField, Input } from '@/components/ui';
import { postAuthDestination } from '@/lib/auth-navigation';
import { auth } from '@/lib/firebase';
import { serviceInquiryHref } from '@/lib/marketing';

const signupLinkClass = 'font-semibold text-[#092645] underline-offset-4 hover:underline';

function SignupLink() {
  const redirect = postAuthDestination(useSearchParams().get('redirect'));
  const href = redirect === '/dashboard' ? '/signup' : `/signup?${new URLSearchParams({ redirect })}`;
  return (
    <Link href={href} className={signupLinkClass}>
      Create an account
    </Link>
  );
}

function StatusNotice() {
  const registered = useSearchParams().get('registered') === 'true';
  if (!registered) return null;
  return (
    <Alert variant="success" title="Account created">
      Your account is ready. Log in below to access your tax preparation workspace.
    </Alert>
  );
}

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [signInMethod, setSignInMethod] = useState<'email' | 'google' | null>(null);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    router.prefetch(postAuthDestination(new URLSearchParams(window.location.search).get('redirect')));
    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
    fetch(`${API_URL}/health`, { method: 'GET' }).catch(() => {});
  }, [router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignInMethod('email');
    setError('');
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ username: email, password }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || 'Incorrect email or password.');
      }
      const data = await response.json();
      localStorage.setItem('access_token', data.access_token);
      if (data.user?.full_name) {
        localStorage.setItem('verified_name', data.user.full_name);
      }
      if (data.user?.email) {
        localStorage.setItem('user_email', data.user.email);
      }
      router.push(postAuthDestination(new URLSearchParams(window.location.search).get('redirect')));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to log in. Please verify your details and try again.');
    } finally {
      setSignInMethod(null);
    }
  };

  const handleGoogleSignIn = async () => {
    setSignInMethod('google');
    setError('');
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const idToken = await result.user.getIdToken();
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

      const loginResponse = await fetch(`${API_URL}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_token: idToken }),
      });

      if (loginResponse.ok) {
        const data = await loginResponse.json();
        localStorage.setItem('access_token', data.access_token);
        if (data.user?.full_name) {
          localStorage.setItem('verified_name', data.user.full_name);
        }
        if (data.user?.email) {
          localStorage.setItem('user_email', data.user.email);
        }
        router.push(postAuthDestination(new URLSearchParams(window.location.search).get('redirect')));
      } else {
        const errJson = await loginResponse.json().catch(() => ({}));
        throw new Error(errJson.detail || 'Failed to verify Google sign-in with the server.');
      }
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
    } finally {
      setSignInMethod(null);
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
            <p className="text-xs font-bold uppercase tracking-wider text-[#9A4A07]">Welcome back</p>
            <h1 className="mt-1 font-heading text-2xl font-extrabold tracking-tight text-[#092645] sm:text-3xl">
              Log in to your account
            </h1>
            <p className="mt-1.5 text-sm text-[#475569]">
              Continue preparing your return or review saved tax estimates.
            </p>
          </div>

          <Card className="space-y-5 p-6 sm:p-7">
            <Suspense fallback={null}>
              <StatusNotice />
            </Suspense>

            {error && (
              <Alert variant="error" title="Sign-in unsuccessful">
                {error}
              </Alert>
            )}

            <button
              type="button"
              disabled={signInMethod !== null}
              onClick={handleGoogleSignIn}
              className="flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-3 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#092645] shadow-2xs transition-colors hover:bg-[#F5F7FA] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span>{signInMethod === 'google' ? 'Signing in with Google…' : 'Continue with Google'}</span>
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

            <form onSubmit={handleLogin} className="space-y-4">
              <FormField label="Email address" htmlFor="email" required>
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </FormField>

              <FormField label="Password" htmlFor="password" required>
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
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

              <Button
                type="submit"
                variant="primary"
                loading={signInMethod === 'email'}
                loadingText="Logging in…"
                disabled={signInMethod !== null}
                className="w-full"
              >
                Log in
              </Button>
            </form>

            <div className="border-t border-[#E2E8F0] pt-4 text-center">
              <button
                type="button"
                onClick={() => setRecoveryOpen((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#092645] hover:underline"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Forgot password or trouble signing in?</span>
              </button>

              {recoveryOpen && (
                <div className="mt-3 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-3.5 text-left text-xs leading-relaxed text-[#475569]">
                  If you signed up with Google, use <strong>Continue with Google</strong> above. For email-password account recovery, email{' '}
                  <a href={serviceInquiryHref('account recovery')} className="font-semibold text-[#092645] underline">
                    support
                  </a>{' '}
                  or visit{' '}
                  <Link href="/contact" className="font-semibold text-[#092645] underline">
                    Contact support
                  </Link>
                  .
                </div>
              )}
            </div>
          </Card>

          <p className="mt-5 text-center text-sm text-[#475569]">
            New to TAXVA?{' '}
            <Suspense
              fallback={
                <Link href="/signup" className={signupLinkClass}>
                  Create an account
                </Link>
              }
            >
              <SignupLink />
            </Suspense>
          </p>
        </div>

        <p className="text-center text-xs text-[#64748B] lg:text-left">
          Protected by encrypted HTTPS transport &amp; session tokens.
        </p>
      </main>
    </div>
  );
}
