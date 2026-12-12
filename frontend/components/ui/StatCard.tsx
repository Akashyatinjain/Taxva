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
  navy: { iconWrap: 'bg-[#F5F7FA] text-[#092645] border-[#E2E8F0]', detail: 'text-[#64748B]' },
  orange: { iconWrap: 'bg-[#FFF2E6] text-[#9A4A07] border-[#F58220]/30', detail: 'text-[#9A4A07]' },
  success: { iconWrap: 'bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0]', detail: 'text-[#15803D]' },
  warning: { iconWrap: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]', detail: 'text-[#B45309]' },
  error: { iconWrap: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]', detail: 'text-[#B91C1C]' },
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
    <div className={cn('rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(9,38,69,0.04)]', className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">{title}</span>
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg border', styles.iconWrap)}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <div className="font-heading text-2xl font-bold tracking-tight text-[#092645] tabular-nums">{value}</div>
      {detail && <p className={cn('mt-1.5 text-xs font-medium', styles.detail)}>{detail}</p>}
    </div>
  );
}
