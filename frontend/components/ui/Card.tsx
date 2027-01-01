import React from 'react';
import { cn } from '@/lib/utils';

const accentTopStyles = {
  none: '',
  navy: 'border-t-2 border-t-[#092645]',
  orange: 'border-t-2 border-t-[#F58220]',
  success: 'border-t-2 border-t-[#15803D]',
};

export function Card({
  children,
  className,
  interactive = false,
  subtle = false,
  accent = 'none',
}: {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
  subtle?: boolean;
  accent?: 'none' | 'navy' | 'orange' | 'success';
}) {
  return (
    <div
      className={cn(
        'rounded-xl border border-[#E2E8F0]',
        subtle
          ? 'bg-[#F5F7FA]'
          : 'bg-white shadow-[0_1px_2px_rgba(9,38,69,0.04),0_6px_18px_-12px_rgba(9,38,69,0.07)]',
        accentTopStyles[accent],
        interactive && 'transition-all duration-200 hover:border-[#092645]/35 hover:shadow-[0_4px_14px_-4px_rgba(9,38,69,0.09)]',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('border-b border-[#E2E8F0] px-5 py-4 sm:px-6', className)}>{children}</div>;
}

export function CardTitle({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <h2 className={cn('font-heading text-lg font-bold tracking-tight text-[#092645]', className)}>{children}</h2>;
}

export function CardDescription({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <p className={cn('mt-1 text-sm text-[#64748B]', className)}>{children}</p>;
}

export function CardContent({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('p-5 sm:p-6', className)}>{children}</div>;
}
