'use client';

import Link from 'next/link';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button, Card } from '@/components/ui';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Card className="mx-auto max-w-lg p-6 text-center sm:p-8">
      <span className="mx-auto grid size-12 place-items-center rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
      </span>
      <h1 className="mt-4 font-heading text-xl font-bold text-[#092645]">Unable to render workspace section</h1>
      <p className="mt-2 text-sm text-[#475569]">
        {error.message || 'An unexpected error occurred while loading your tax workspace.'}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button variant="primary" onClick={reset}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Retry</span>
        </Button>
        <Link href="/dashboard" className="btn-secondary">
          Back to Dashboard
        </Link>
      </div>
    </Card>
  );
}
