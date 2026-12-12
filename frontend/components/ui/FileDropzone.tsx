'use client';

import React, { useId, useState } from 'react';
import { FileText, Trash2, UploadCloud, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export function FileDropzone({
  files,
  onFilesChange,
  accept = '.pdf,application/pdf',
  multiple = true,
  maxFiles = 5,
  maxBytesPerFile = 8 * 1024 * 1024,
  disabled = false,
  formatLabel = 'PDF files only',
  sizeLabel = 'Up to 8 MB per file, max 5 files',
  error,
}: {
  files: File[];
  onFilesChange: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  maxBytesPerFile?: number;
  disabled?: boolean;
  formatLabel?: string;
  sizeLabel?: string;
  error?: string;
}) {
  const [dragging, setDragging] = useState(false);
  const inputId = useId();

  const handleSelect = (incoming: FileList | null) => {
    if (!incoming || disabled) return;
    const list = Array.from(incoming);
    onFilesChange(multiple ? list.slice(0, maxFiles) : list.slice(0, 1));
  };

  const removeAt = (index: number) => {
    if (disabled) return;
    onFilesChange(files.filter((_, i) => i !== index));
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleSelect(e.dataTransfer.files);
        }}
        className={cn(
          'rounded-xl border-2 border-dashed p-6 text-center transition-colors sm:p-8',
          dragging ? 'border-[#F58220] bg-[#FFF2E6]/60' : 'border-[#CBD5E1] bg-[#F5F7FA]/70',
          disabled && 'pointer-events-none opacity-60',
        )}
      >
        <div className="mx-auto mb-3 grid size-12 place-items-center rounded-xl border border-[#E2E8F0] bg-white text-[#092645]">
          <UploadCloud className="h-6 w-6 text-[#153B60]" aria-hidden="true" />
        </div>
        <p className="font-heading text-base font-bold text-[#092645]">
          Drag and drop your {multiple ? 'Form 16 PDFs' : 'document'} here
        </p>
        <p className="mt-1 text-xs text-[#475569] sm:text-sm">
          {formatLabel} · {sizeLabel}
        </p>

        <div className="mt-5">
          <label
            htmlFor={inputId}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#092645] shadow-2xs transition-colors hover:bg-[#F5F7FA] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#092645]"
          >
            {files.length > 0 ? 'Replace selected files' : 'Browse files'}
            <input
              id={inputId}
              type="file"
              accept={accept}
              multiple={multiple}
              disabled={disabled}
              className="sr-only"
              onChange={(e) => {
                handleSelect(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {files.length > 0 && (
        <ul aria-label="Selected files" className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white">
          {files.map((file, idx) => {
            const tooBig = file.size > maxBytesPerFile;
            return (
              <li key={`${file.name}-${idx}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
                    <FileText className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#092645]">{file.name}</p>
                    <p className={cn('text-xs', tooBig ? 'font-medium text-[#B91C1C]' : 'text-[#64748B]')}>
                      {formatBytes(file.size)}
                      {tooBig ? ' — Exceeds 8 MB limit' : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeAt(idx)}
                  disabled={disabled}
                  aria-label={`Remove ${file.name}`}
                  className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-[#64748B] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C] disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-sm text-[#991B1B]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
