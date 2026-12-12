'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface TabOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export function Tabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel = 'Sections',
  className,
}: {
  tabs: ReadonlyArray<TabOption<T>>;
  activeTab: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn('inline-flex max-w-full flex-wrap gap-1 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-1', className)}
    >
      {tabs.map((tab) => {
        const selected = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={cn(
              'min-h-[38px] cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm',
              selected
                ? 'bg-white text-[#092645] shadow-2xs ring-1 ring-[#E2E8F0]'
                : 'text-[#475569] hover:text-[#092645]',
            )}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={cn(
                  'ml-2 inline-flex rounded px-1.5 py-0.5 text-[11px] font-bold',
                  selected ? 'bg-[#FFF2E6] text-[#9A4A07]' : 'bg-[#E2E8F0]/70 text-[#475569]',
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
