import React from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

export type AlertVariant = 'info' | 'warning' | 'success' | 'error';

const alertStyles: Record<AlertVariant, { wrapper: string; iconColor: string; Icon: React.ComponentType<{ className?: string }> }> = {
  info: {
    wrapper: 'border-[#E2E8F0] bg-[#F5F7FA] text-[#092645]',
    iconColor: 'text-[#153B60]',
    Icon: Info,
  },
  warning: {
    wrapper: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
    iconColor: 'text-[#B45309]',
    Icon: AlertTriangle,
  },
  success: {
    wrapper: 'border-[#BBF7D0] bg-[#ECFDF5] text-[#14532D]',
    iconColor: 'text-[#15803D]',
    Icon: CheckCircle2,
  },
  error: {
    wrapper: 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]',
    iconColor: 'text-[#B91C1C]',
    Icon: AlertCircle,
  },
};

export function Alert({
  variant = 'info',
  title,
  children,
  action,
  className,
}: {
  variant?: AlertVariant;
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  const { wrapper, iconColor, Icon } = alertStyles[variant];
  const role = variant === 'error' || variant === 'warning' ? 'alert' : 'status';

  return (
    <div
      role={role}
      className={cn(
        'flex flex-col gap-3 rounded-xl border p-4 text-sm sm:flex-row sm:items-start sm:justify-between',
        wrapper,
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', iconColor)} aria-hidden="true" />
        <div className="min-w-0 space-y-0.5">
          {title && <p className="font-semibold">{title}</p>}
          <div className="text-xs leading-relaxed sm:text-sm">{children}</div>
        </div>
      </div>
      {action && <div className="shrink-0 self-start">{action}</div>}
    </div>
  );
}
