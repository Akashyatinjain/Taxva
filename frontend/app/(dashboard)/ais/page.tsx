'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, FileJson, ShieldCheck } from 'lucide-react';
import { Alert, Badge, Card, FileDropzone, PageHeader } from '@/components/ui';

export default function AISUploadPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [preview, setPreview] = useState<{ filename: string; topKeys: string[]; sizeBytes: number } | null>(null);
  const [error, setError] = useState<string>();

  const handleInspect = async () => {
    const file = files[0];
    if (!file) return;
    setError(undefined);
    setPreview(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (typeof parsed !== 'object' || parsed === null) {
        throw new Error('Selected JSON does not contain an object structure.');
      }
      setPreview({
        filename: file.name,
        topKeys: Object.keys(parsed).slice(0, 12),
        sizeBytes: file.size,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read JSON file. Confirm it is a valid AIS/TIS export.');
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'AIS Preview' }]}
        title="AIS / TIS JSON Preview"
        subtitle="Inspect a downloaded Annual Information Statement (AIS) JSON locally, or use PAN prefill verification."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="space-y-5 p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
                <FileJson className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-heading text-lg font-bold text-[#092645]">Local AIS JSON Inspector</h2>
                <p className="text-xs text-[#64748B]">Reads file structure locally in your browser</p>
              </div>
            </div>
            <Badge variant="navy">Optional</Badge>
          </div>

          <FileDropzone
            files={files}
            onFilesChange={(next) => {
              setFiles(next);
              setError(undefined);
              setPreview(null);
            }}
            accept=".json,application/json"
            multiple={false}
            maxFiles={1}
            formatLabel="AIS/TIS .json files only"
            sizeLabel="Local browser inspection only"
            error={error}
          />

          {preview && (
            <Alert variant="success" title={`Loaded ${preview.filename}`}>
              <p>File size: {(preview.sizeBytes / 1024).toFixed(1)} KB.</p>
              <p className="mt-1">
                Top-level sections found:{' '}
                <span className="font-mono font-semibold">
                  {preview.topKeys.length > 0 ? preview.topKeys.join(', ') : 'Empty JSON object'}
                </span>
              </p>
            </Alert>
          )}

          <div className="flex flex-wrap justify-between gap-3 border-t border-[#E2E8F0] pt-4">
            <Link href="/compare" className="btn-secondary">
              Skip to Compare Regimes
            </Link>
            <button
              type="button"
              disabled={files.length === 0}
              onClick={handleInspect}
              className="btn-primary"
            >
              <span>Inspect JSON Structure</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </Card>

        <div className="rounded-xl bg-[#092645] p-6 text-white lg:col-span-5">
          <span className="grid size-10 place-items-center rounded-lg bg-[#F58220] text-[#092645]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-heading text-xl font-bold">Automatic ITD Prefill</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Where Sandbox ERI prefill is enabled, verifying your PAN and Aadhaar OTP fetches Form 26AS and AIS salary &amp; interest fields directly into your tax profile.
          </p>
          <div className="mt-6">
            <Link href="/verify-pan" className="btn-primary w-full">
              <span>Verify PAN for Prefill</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
