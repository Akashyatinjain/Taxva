'use client';

import React from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StepItem {
  id: string;
  label: string;
  description?: string;
  href?: string;
}

export function Stepper({
  steps,
  activeStepIndex,
  completedIndices = [],
  className,
}: {
  steps: ReadonlyArray<StepItem>;
  activeStepIndex: number;
  completedIndices?: number[];
  className?: string;
}) {
  return (
    <nav aria-label="Filing workflow steps" className={cn('w-full', className)}>
      <ol className="grid grid-cols-2 divide-x divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(9,38,69,0.04)] sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
        {steps.map((step, index) => {
          const isComplete = completedIndices.includes(index) || index < activeStepIndex;
          const isCurrent = index === activeStepIndex;
          const content = (
            <div
              className={cn(
                'relative flex h-full items-center gap-2.5 px-3.5 py-3 transition-colors',
                isCurrent
                  ? 'bg-[#FFF2E6]/65 text-[#092645] after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-[#F58220]'
                  : isComplete
                  ? 'bg-[#F5F7FA]/60 text-[#092645] hover:bg-[#F5F7FA]'
                  : 'bg-white text-[#64748B] hover:bg-[#F5F7FA]/45',
              )}
            >
              <span
                className={cn(
                  'grid size-6 shrink-0 place-items-center rounded-md text-[11px] font-bold',
                  isCurrent
                    ? 'bg-[#F58220] text-[#092645]'
                    : isComplete
                    ? 'bg-[#092645] text-white'
                    : 'border border-[#E2E8F0] bg-white text-[#64748B]',
                )}
              >
                {isComplete && !isCurrent ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : index + 1}
              </span>
              <div className="min-w-0">
                <p
                  className={cn(
                    'truncate text-xs font-bold',
                    isCurrent || isComplete ? 'text-[#092645]' : 'text-[#475569]',
                  )}
                >
                  {step.label}
                </p>
                {step.description && <p className="truncate text-[11px] text-[#64748B]">{step.description}</p>}
              </div>
            </div>
          );

          return (
            <li key={step.id} aria-current={isCurrent ? 'step' : undefined}>
              {step.href ? (
                <Link href={step.href} className="block h-full focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#092645]">
                  {content}
                </Link>
              ) : (
                content
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
