import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatCardProps {
  title: string;
  value: string;
  detail?: string;
  icon: LucideIcon;
  tone?: 'navy' | 'orange' | 'success' | 'warning' | 'error';
  className?: string;
}

const toneStyles = {
  navy: {
    topBorder: 'border-t-[#092645]',
    iconColor: 'text-[#153B60]',
    detail: 'text-[#64748B]',
  },
  orange: {
    topBorder: 'border-t-[#F58220]',
    iconColor: 'text-[#F58220]',
    detail: 'text-[#9A4A07]',
  },
  success: {
    topBorder: 'border-t-[#15803D]',
    iconColor: 'text-[#15803D]',
    detail: 'text-[#15803D]',
  },
  warning: {
    topBorder: 'border-t-[#B45309]',
    iconColor: 'text-[#B45309]',
    detail: 'text-[#B45309]',
  },
  error: {
    topBorder: 'border-t-[#B91C1C]',
    iconColor: 'text-[#B91C1C]',
    detail: 'text-[#B91C1C]',
  },
};

export function StatCard({
  title,
  value,
  detail,
  icon: Icon,
  tone = 'navy',
  className,
}: StatCardProps) {
  const styles = toneStyles[tone];

  return (
    <div
      className={cn(
        'rounded-xl border border-t-2 border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(9,38,69,0.04)]',
        styles.topBorder,
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">{title}</span>
        <Icon className={cn('h-4 w-4 shrink-0', styles.iconColor)} aria-hidden="true" />
      </div>
      <div className="mt-2.5 font-heading text-2xl font-extrabold tracking-tight text-[#092645] tabular-nums">
        {value}
      </div>
      {detail && <p className={cn('mt-1.5 truncate text-xs font-medium', styles.detail)}>{detail}</p>}
    </div>
  );
}
