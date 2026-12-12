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
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {steps.map((step, index) => {
          const isComplete = completedIndices.includes(index) || index < activeStepIndex;
          const isCurrent = index === activeStepIndex;
          const content = (
            <div
              className={cn(
                'flex h-full items-center gap-2.5 rounded-lg border px-3 py-2.5 transition-colors',
                isCurrent
                  ? 'border-[#F58220] bg-[#FFF2E6] text-[#092645]'
                  : isComplete
                  ? 'border-[#E2E8F0] bg-[#F5F7FA] text-[#092645]'
                  : 'border-[#E2E8F0] bg-white text-[#64748B]',
              )}
            >
              <span
                className={cn(
                  'grid size-6 shrink-0 place-items-center rounded-md text-xs font-bold',
                  isCurrent
                    ? 'bg-[#F58220] text-[#092645]'
                    : isComplete
                    ? 'bg-[#092645] text-white'
                    : 'bg-[#F5F7FA] text-[#64748B]',
                )}
              >
                {isComplete && !isCurrent ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : index + 1}
              </span>
              <div className="min-w-0">
                <p className={cn('truncate text-xs font-bold', isCurrent || isComplete ? 'text-[#092645]' : 'text-[#475569]')}>
                  {step.label}
                </p>
                {step.description && <p className="truncate text-[11px] text-[#64748B]">{step.description}</p>}
              </div>
            </div>
          );

          return (
            <li key={step.id} aria-current={isCurrent ? 'step' : undefined}>
              {step.href ? (
                <Link href={step.href} className="block h-full rounded-lg focus-visible:outline-2 focus-visible:outline-[#092645]">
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
