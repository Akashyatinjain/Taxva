'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Check, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ProgressBar } from './ProgressBar';

const steps = [
  { name: 'PAN', href: '/verify-pan' },
  { name: 'Upload', href: '/upload' },
  { name: 'Review', href: '/review' },
  { name: 'Compare', href: '/compare' },
  { name: 'Plan', href: '/select-plan' },
  { name: 'File', href: '/export' },
];

export function FilingProgress({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname();
  const currentIndex = steps.findIndex((s) => pathname.startsWith(s.href));
  const activeIndex = currentIndex === -1 ? 0 : currentIndex;
  const pct = Math.round(((activeIndex + 1) / steps.length) * 100);

  if (compact) {
    return (
      <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-3">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-semibold text-[#092645]">Filing Progress</span>
          <span className="font-bold text-[#092645] tabular-nums">{pct}%</span>
        </div>
        <ProgressBar value={pct} label="Filing progress" tone="orange" />
        <p className="mt-2 text-xs text-[#475569]">
          Step {activeIndex + 1} of {steps.length}: {steps[activeIndex]?.name}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-heading text-sm font-bold text-[#092645]">Your Filing Journey</h3>
        <span className="text-xs font-semibold text-[#64748B] tabular-nums">
          Step {activeIndex + 1} of {steps.length}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {steps.map((step, idx) => {
          const isComplete = idx < activeIndex;
          const isCurrent = idx === activeIndex;

          return (
            <Link
              key={step.name}
              href={step.href}
              className={cn(
                'flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors',
                isCurrent
                  ? 'border-[#F58220] bg-[#FFF2E6] text-[#092645]'
                  : isComplete
                  ? 'border-[#E2E8F0] bg-[#F5F7FA] text-[#092645]'
                  : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#CBD5E1]',
              )}
            >
              <span
                className={cn(
                  'grid size-5 shrink-0 place-items-center rounded text-[11px] font-bold',
                  isCurrent
                    ? 'bg-[#F58220] text-[#092645]'
                    : isComplete
                    ? 'bg-[#092645] text-white'
                    : 'bg-[#F5F7FA] text-[#64748B]',
                )}
              >
                {isComplete ? <Check className="h-3 w-3" aria-hidden="true" /> : idx + 1}
              </span>
              <span className="truncate">{step.name}</span>
            </Link>
          );
        })}
      </div>
      <Link
        href={steps[activeIndex]?.href || '/upload'}
        className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#092645] underline-offset-4 hover:underline"
      >
        Continue filing <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}
