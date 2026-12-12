'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ButtonVariant = 'primary' | 'navy' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-[#F58220] text-[#092645] font-bold hover:bg-[#DE7012] active:bg-[#CC640B] shadow-xs',
  navy:
    'bg-[#092645] text-white font-semibold hover:bg-[#153B60] active:bg-[#092645] shadow-xs',
  secondary:
    'border border-[#E2E8F0] bg-white text-[#092645] font-semibold hover:bg-[#F5F7FA] hover:border-[#CBD5E1] shadow-2xs',
  ghost:
    'bg-transparent text-[#092645] font-semibold hover:bg-[#F5F7FA]',
  danger:
    'bg-[#B91C1C] text-white font-semibold hover:bg-[#991B1B] shadow-xs',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'min-h-[38px] px-3.5 py-2 text-xs rounded-lg',
  md: 'min-h-[44px] px-5 py-2.5 text-sm rounded-lg',
  lg: 'min-h-[48px] px-6 py-3 text-sm rounded-lg',
};

export function buttonClasses({
  variant = 'primary',
  size = 'md',
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}) {
  return cn(
    'inline-flex cursor-pointer items-center justify-center gap-2 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#092645] disabled:cursor-not-allowed disabled:opacity-50',
    variantStyles[variant],
    sizeStyles[size],
    className,
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  loadingText?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', loading = false, loadingText, disabled, children, className, type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={buttonClasses({ variant, size, className })}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />}
        <span className="inline-flex items-center justify-center gap-2">{loading && loadingText ? loadingText : children}</span>
      </button>
    );
  },
);

Button.displayName = 'Button';
