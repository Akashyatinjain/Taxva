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
  const [dropWarning, setDropWarning] = useState<string>('');
  const inputId = useId();

  const handleSelect = (incoming: FileList | null) => {
    if (!incoming || disabled) return;
    setDropWarning('');
    const list = Array.from(incoming);

    const acceptedExts = accept
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.startsWith('.'));

    const validIncoming: File[] = [];
    const warnings: string[] = [];

    for (const file of list) {
      const lower = file.name.toLowerCase();
      if (acceptedExts.length > 0 && !acceptedExts.some((ext) => lower.endsWith(ext))) {
        warnings.push(`${file.name} skipped (unsupported file format).`);
        continue;
      }
      if (file.size > maxBytesPerFile) {
        warnings.push(`${file.name} exceeds ${Math.round(maxBytesPerFile / (1024 * 1024))} MB limit.`);
        continue;
      }
      validIncoming.push(file);
    }

    if (!multiple) {
      if (warnings.length) setDropWarning(warnings[0]);
      onFilesChange(validIncoming.slice(0, 1));
      return;
    }

    const merged = [...files];
    for (const file of validIncoming) {
      const dup = merged.some((existing) => existing.name === file.name && existing.size === file.size);
      if (dup) {
        warnings.push(`${file.name} is already selected.`);
        continue;
      }
      if (merged.length >= maxFiles) {
        warnings.push(`Maximum ${maxFiles} files can be queued together.`);
        break;
      }
      merged.push(file);
    }

    if (warnings.length) {
      setDropWarning(warnings.join(' '));
    }
    onFilesChange(merged);
  };

  const removeAt = (index: number) => {
    if (disabled) return;
    setDropWarning('');
    onFilesChange(files.filter((_, i) => i !== index));
  };

  const clearAll = () => {
    if (disabled) return;
    setDropWarning('');
    onFilesChange([]);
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
          'group rounded-xl border-2 border-dashed p-6 text-center transition-all sm:p-8',
          dragging
            ? 'border-[#F58220] bg-[#FFF2E6]/75'
            : 'border-[#CBD5E1] bg-[#F5F7FA]/60 hover:border-[#092645]/40 hover:bg-[#F5F7FA]',
          disabled && 'pointer-events-none opacity-60',
        )}
      >
        <div className="mx-auto mb-3 grid size-11 place-items-center rounded-lg border border-[#E2E8F0] bg-white text-[#092645] shadow-2xs transition-colors group-hover:border-[#092645]/30">
          <UploadCloud className="h-5 w-5 text-[#153B60]" aria-hidden="true" />
        </div>
        <p className="font-heading text-base font-bold text-[#092645]">
          Drag and drop your {multiple ? 'Form 16 PDFs' : 'document'} here
        </p>
        <p className="mt-1 text-xs text-[#475569] sm:text-sm">
          {formatLabel} · {sizeLabel}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <label
            htmlFor={inputId}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#092645] shadow-2xs transition-colors hover:bg-[#F5F7FA] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#092645]"
          >
            {files.length > 0 && multiple ? 'Add more files' : files.length > 0 ? 'Replace file' : 'Browse files'}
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
          {files.length > 0 && (
            <button
              type="button"
              onClick={clearAll}
              disabled={disabled}
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:text-[#B91C1C]"
            >
              Clear selection
            </button>
          )}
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

      {(error || dropWarning) && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-sm text-[#991B1B]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
          <span>{error || dropWarning}</span>
        </div>
      )}
    </div>
  );
}
