'use client';

import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { MOTION_EASE } from '@/lib/motion';

function useModalFocusAndLock(open: boolean, onClose: () => void, closeBtnRef: React.RefObject<HTMLButtonElement | null>) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, closeBtnRef]);
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = 'max-w-lg',
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
  footer?: React.ReactNode;
}) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  useModalFocusAndLock(open, onClose, closeBtnRef);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="taxva-dialog-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-[#092645]/50 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.99 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
            className={cn(
              'relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl',
              maxWidthClass,
            )}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-5 py-4 sm:px-6">
              <div>
                <h2 id="taxva-dialog-title" className="font-heading text-lg font-bold text-[#092645]">
                  {title}
                </h2>
                {description && <p className="mt-1 text-xs text-[#64748B] sm:text-sm">{description}</p>}
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F5F7FA] hover:text-[#092645]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
            {footer && <div className="border-t border-[#E2E8F0] bg-[#F5F7FA] px-5 py-4 sm:px-6">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  badge,
  subtitle,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  badge?: React.ReactNode;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const drawerCloseBtnRef = useRef<HTMLButtonElement>(null);
  useModalFocusAndLock(open, onClose, drawerCloseBtnRef);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="taxva-drawer-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-[#092645]/50 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: MOTION_EASE }}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#E2E8F0] bg-white shadow-2xl sm:max-w-lg"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-5 py-5 sm:px-6">
              <div>
                {badge && <div className="mb-2">{badge}</div>}
                <h2 id="taxva-drawer-title" className="font-heading text-xl font-bold text-[#092645]">
                  {title}
                </h2>
                {subtitle && <p className="mt-1 text-xs text-[#64748B] sm:text-sm">{subtitle}</p>}
              </div>
              <button
                ref={drawerCloseBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Close panel"
                className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F5F7FA] hover:text-[#092645]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
            {footer && <div className="border-t border-[#E2E8F0] bg-[#F5F7FA] px-5 py-4 sm:px-6">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
