import React from 'react';
import { cn } from '@/lib/utils';

export function ProgressBar({
  value,
  max = 100,
  label,
  tone = 'navy',
  className,
}: {
  value: number;
  max?: number;
  label?: string;
  tone?: 'navy' | 'orange' | 'success';
  className?: string;
}) {
  const safeMax = max > 0 ? max : 100;
  const pct = Math.min(100, Math.max(0, Math.round((value / safeMax) * 100)));

  const barColors = {
    navy: 'bg-[#092645]',
    orange: 'bg-[#F58220]',
    success: 'bg-[#15803D]',
  };

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn('h-2 w-full overflow-hidden rounded-md bg-[#E2E8F0]', className)}
    >
      <div
        className={cn('h-full rounded-md transition-all duration-300', barColors[tone])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
