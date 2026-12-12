'use client';

import Link from 'next/link';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui';
import { Logo } from '@/components/Logo';

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F7FA] px-4 py-12 text-center text-[#092645]">
      <Logo size="md" />
      <div className="mt-8 w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
        <span className="mx-auto grid size-12 place-items-center rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-heading text-xl font-bold text-[#092645]">Unable to load this view</h1>
        <p className="mt-2 text-sm text-[#475569]">
          {error.message || 'An unexpected application error occurred. You can retry loading or return to home.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button variant="primary" onClick={reset}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Try Again</span>
          </Button>
          <Link href="/" className="btn-secondary">
            Return Home
          </Link>
        </div>
      </div>
    </div>
  );
}
