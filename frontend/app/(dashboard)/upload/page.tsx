'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, FileText, Loader2, ShieldCheck } from 'lucide-react';
import { Alert, Badge, Button, Card, FileDropzone, PageHeader, Stepper } from '@/components/ui';
import { CURRENT_ASSESSMENT_YEAR } from '@/lib/assessmentYear';
import { ITR_FILING_STEPS } from '@/lib/filing-steps';

export default function UploadPage() {
  const uploadStarted = useRef(false);
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const router = useRouter();

  const handleFilesChange = (selection: File[]) => {
    setFiles(selection);
    setStatus('idle');
    setErrorMessage('');
  };

  const importForm16 = async () => {
    if (uploadStarted.current) return;

    if (files.length === 0 || files.some((file) => !file.name.toLowerCase().endsWith('.pdf'))) {
      setStatus('error');
      setErrorMessage('Select unlocked Form 16 PDF files (.pdf) to continue.');
      return;
    }
    if (files.length > 5) {
      setStatus('error');
      setErrorMessage('You can import up to 5 Form 16 PDFs at once.');
      return;
    }
    if (files.some((file) => file.size > 8 * 1024 * 1024)) {
      setStatus('error');
      setErrorMessage('Each PDF must be 8 MB or smaller.');
      return;
    }

    uploadStarted.current = true;
    setStatus('processing');
    setErrorMessage('');
    router.prefetch('/review');

    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token');
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const formData = new FormData();
      const isBatch = files.length > 1;
      for (const file of files) formData.append(isBatch ? 'files' : 'file', file);

      const response = await fetch(`${API_URL}/api/upload/form16${isBatch ? '/batch' : ''}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => null);
        throw new Error(errJson?.detail || 'Upload failed. Verify your Form 16 PDF and try again.');
      }

      const data = await response.json();
      localStorage.setItem('parsedTaxData', JSON.stringify(data.parsed_data));
      if (data.parsed_data?.pan) {
        localStorage.setItem('verified_pan', data.parsed_data.pan);
      }
      setStatus('success');
      router.push('/review');
    } catch (error: unknown) {
      uploadStarted.current = false;
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Upload failed. Check your PDF and retry.');
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <Stepper steps={ITR_FILING_STEPS} activeStepIndex={1} />

      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Upload Form 16' }]}
        title="Import your tax documents"
        subtitle={`Upload Form 16 PDFs for AY ${CURRENT_ASSESSMENT_YEAR} or start with PAN verification and government prefill.`}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Manual Form 16 Upload (Primary Action) */}
        <Card className="p-6 lg:col-span-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-heading text-lg font-bold text-[#092645]">Form 16 PDF Upload</h2>
                <p className="text-xs text-[#64748B]">Single PDF or batch of up to 5 employers together</p>
              </div>
            </div>
            <Badge variant="navy">AY {CURRENT_ASSESSMENT_YEAR}</Badge>
          </div>

          {status === 'processing' ? (
            <div role="status" className="flex flex-col items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] px-6 py-12 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#F58220]" aria-hidden="true" />
              <p className="mt-4 font-heading text-base font-bold text-[#092645]">
                Parsing {files.length === 1 ? 'Form 16 PDF' : `${files.length} Form 16 PDFs`}…
              </p>
              <p className="mt-1 text-xs text-[#475569]">
                Extracting gross salary, employer details, Section 80C, and TDS credited.
              </p>
            </div>
          ) : status === 'success' ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-6 py-12 text-center">
              <CheckCircle2 className="h-10 w-10 text-[#15803D]" aria-hidden="true" />
              <h3 className="mt-3 font-heading text-lg font-bold text-[#092645]">Form 16 extraction complete</h3>
              <p className="mt-1 text-sm text-[#15803D]">Confirmed by server. Redirecting to Return Review…</p>
              <Link href="/review" className="btn-primary mt-5">
                <span>Open Return Review</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="space-y-5">
              <FileDropzone
                files={files}
                onFilesChange={handleFilesChange}
                error={status === 'error' ? errorMessage : undefined}
              />

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
                <Link href="/review" className="text-xs font-semibold text-[#092645] underline-offset-4 hover:underline">
                  Enter or edit figures manually instead
                </Link>
                <div className="flex flex-wrap gap-2">
                  {status === 'error' && files.length > 0 && (
                    <Button variant="secondary" onClick={importForm16}>
                      Retry Extraction
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    disabled={files.length === 0}
                    onClick={importForm16}
                  >
                    <span>{files.length <= 1 ? 'Import Form 16' : `Import ${files.length} Form 16s`}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </Card>

        {/* Government Prefill Option */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <div className="flex flex-1 flex-col justify-between rounded-xl bg-[#092645] p-6 text-white">
            <div>
              <span className="grid size-10 place-items-center rounded-lg bg-[#F58220] text-[#092645]">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 font-heading text-xl font-bold">Government Prefill Flow</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Verify your PAN and authorize an ITD Aadhaar OTP session to import supported Form 26AS and AIS salary/TDS details directly.
              </p>
            </div>

            <div className="mt-6 space-y-3 border-t border-white/15 pt-5">
              <Link href="/verify-pan" className="btn-primary w-full">
                <span>Start PAN &amp; OTP Verification</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <p className="text-center text-[11px] text-slate-300">
                Uses single-session OTP authentication where ERI endpoints are configured.
              </p>
            </div>
          </div>

          <Alert variant="info" title="Multi-employer tip">
            If you changed jobs during the financial year, select all Form 16 PDFs together so TAXVA aggregates salary and TDS across employers without duplicating annual deductions.
          </Alert>
        </div>
      </div>
    </div>
  );
}
