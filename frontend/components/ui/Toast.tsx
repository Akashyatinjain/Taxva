'use client';

import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 4500);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  const iconMap = {
    success: <CheckCircle2 className="h-4 w-4 text-[#15803D]" aria-hidden="true" />,
    error: <AlertCircle className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />,
    info: <Info className="h-4 w-4 text-[#153B60]" aria-hidden="true" />,
  };

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          role={toast.type === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.18 }}
          className={cn(
            'fixed inset-x-3 bottom-4 z-50 flex items-center gap-3 rounded-xl border bg-white px-4 py-3 text-sm font-medium text-[#092645] shadow-lg sm:inset-x-auto sm:right-6 sm:bottom-6 sm:max-w-sm',
            toast.type === 'error' ? 'border-[#FECACA]' : toast.type === 'success' ? 'border-[#BBF7D0]' : 'border-[#E2E8F0]',
          )}
        >
          {iconMap[toast.type]}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#092645]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
