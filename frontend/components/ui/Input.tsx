'use client';

import React, { useId } from 'react';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function FormField({ label, htmlFor, hint, error, required, children, className }: FormFieldProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="block text-sm font-semibold text-[#092645]">
        {label}
        {required && (
          <span className="ml-1 text-[#B91C1C]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && <p className="text-xs leading-relaxed text-[#64748B]">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs font-medium text-[#B91C1C]">
          {error}
        </p>
      )}
    </div>
  );
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
  trailingElement?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, error, trailingElement, ...props }, ref) => {
    if (trailingElement) {
      return (
        <div className="relative">
          <input
            ref={ref}
            aria-invalid={error || undefined}
            className={cn(
              'input-field pr-12',
              error && 'border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/15',
              className,
            )}
            {...props}
          />
          <div className="absolute inset-y-0 right-0 flex items-center pr-2">{trailingElement}</div>
        </div>
      );
    }

    return (
      <input
        ref={ref}
        aria-invalid={error || undefined}
        className={cn(
          'input-field',
          error && 'border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/15',
          className,
        )}
        {...props}
      />
    );
  },
);

Input.displayName = 'Input';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  error?: boolean;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, error, children, ...props }, ref) => {
    return (
      <select
        ref={ref}
        aria-invalid={error || undefined}
        className={cn(
          'input-field cursor-pointer bg-white',
          error && 'border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/15',
          className,
        )}
        {...props}
      >
        {children}
      </select>
    );
  },
);

Select.displayName = 'Select';

export function SearchBar({
  value,
  onChange,
  placeholder = 'Search...',
  label = 'Search',
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn('relative', className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="input-field pl-10"
      />
    </div>
  );
}
