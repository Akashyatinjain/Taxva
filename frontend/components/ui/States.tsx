import React from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './Button';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('animate-pulse rounded-lg bg-[#E2E8F0]/80', className)} />;
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F5F7FA] px-6 py-10 text-center',
        className,
      )}
    >
      <div className="mb-3 grid size-11 place-items-center rounded-lg border border-[#E2E8F0] bg-white text-[#092645]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-heading text-base font-bold text-[#092645]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#475569]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  className,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-start justify-between gap-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-5 text-[#991B1B] sm:flex-row sm:items-center',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-bold">{title}</h3>
          <p className="mt-0.5 text-sm text-[#991B1B]">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="shrink-0 border-[#FECACA]">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
        </Button>
      )}
    </div>
  );
}
