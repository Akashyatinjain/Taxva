'use client';

import React, { useId, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Tooltip({
  content,
  label = 'More information',
  className,
}: {
  content: string;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();

  return (
    <span
      className={cn('relative inline-flex items-center', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex cursor-pointer items-center justify-center rounded text-[#64748B] transition-colors hover:text-[#092645]"
      >
        <HelpCircle className="h-4 w-4" aria-hidden="true" />
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="fixed inset-x-4 bottom-4 z-50 rounded-lg border border-[#E2E8F0] bg-[#092645] px-3 py-2 text-xs leading-relaxed font-normal text-white shadow-lg sm:absolute sm:inset-x-auto sm:bottom-full sm:left-1/2 sm:z-40 sm:mb-2 sm:w-60 sm:-translate-x-1/2"
        >
          {content}
        </span>
      )}
    </span>
  );
}
