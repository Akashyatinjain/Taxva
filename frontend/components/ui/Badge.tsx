import React from 'react';
import { cn } from '@/lib/utils';

export type BadgeVariant = 'navy' | 'orange' | 'neutral' | 'success' | 'warning' | 'error';

const badgeStyles: Record<BadgeVariant, string> = {
  navy: 'bg-[#092645]/8 text-[#092645] ring-1 ring-[#092645]/15',
  orange: 'bg-[#FFF2E6] text-[#9A4A07] ring-1 ring-[#F58220]/30',
  neutral: 'bg-[#F5F7FA] text-[#475569] ring-1 ring-[#E2E8F0]',
  success: 'bg-[#ECFDF5] text-[#15803D] ring-1 ring-[#BBF7D0]',
  warning: 'bg-[#FFFBEB] text-[#B45309] ring-1 ring-[#FDE68A]',
  error: 'bg-[#FEF2F2] text-[#B91C1C] ring-1 ring-[#FECACA]',
};

const dotStyles: Record<BadgeVariant, string> = {
  navy: 'bg-[#092645]',
  orange: 'bg-[#F58220]',
  neutral: 'bg-[#64748B]',
  success: 'bg-[#15803D]',
  warning: 'bg-[#B45309]',
  error: 'bg-[#B91C1C]',
};

export function Badge({
  children,
  variant = 'neutral',
  dot = false,
  className,
}: {
  children: React.ReactNode;
  variant?: BadgeVariant;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold',
        badgeStyles[variant],
        className,
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', dotStyles[variant])} aria-hidden="true" />}
      {children}
    </span>
  );
}
