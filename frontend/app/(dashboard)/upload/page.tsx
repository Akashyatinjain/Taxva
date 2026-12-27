'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
  FileDropzone,
  FormField,
  Input,
  PageHeader,
  Select,
  Stepper,
} from '@/components/ui';
import { formatAssessmentYearLabel, useSelectedAssessmentYear } from '@/lib/assessmentYear';
import { extractApiError, getApiBaseUrl, getAuthToken } from '@/lib/auth-client';
import { ITR_FILING_STEPS } from '@/lib/filing-steps';
import { formatINR, writeClientStorage } from '@/lib/format';
import { notifyWorkflowUpdated } from '@/lib/workflow';

type UploadedDoc = {
  id: number;
  filename: string;
  document_type: string;
  assessment_year?: string;
  status: string;
  file_size: number;
  gross_salary: number;
  deductions_80c: number;
  tds_deducted: number;
  employer_name?: string;
  employer_tan?: string;
  financial_year?: string;
  pan?: string;
  confidence_score?: number;
  validation_warnings?: string[];
  uploaded_at?: string;
  has_stored_file?: boolean;
};

type ConflictState = {
  message: string;
  existing: Record<string, unknown>;
  extracted: Record<string, unknown>;
};

export default function UploadPage() {
  const uploadStarted = useRef(false);
  const [selectedAy] = useSelectedAssessmentYear();
  const [files, setFiles] = useState<File[]>([]);
  const [documentType, setDocumentType] = useState<'Form16' | 'Form26AS' | 'SalarySlip' | 'CapitalGains'>('Form16');
  const [pdfPassword, setPdfPassword] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [status, setStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [docs, setDocs] = useState<UploadedDoc[]>([]);
  const [docsTick, setDocsTick] = useState(0);
  const [conflict, setConflict] = useState<ConflictState | null>(null);
  const router = useRouter();

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    const controller = new AbortController();
    fetch(`${getApiBaseUrl()}/api/upload/documents`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!controller.signal.aborted && Array.isArray(data?.documents)) {
          setDocs(data.documents);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [docsTick]);

  const handleFilesChange = (selection: File[]) => {
    setFiles(selection);
    setStatus('idle');
    setErrorMessage('');
    setNeedsPassword(false);
  };

  const uploadViaXhr = (
    url: string,
    token: string,
    formData: FormData,
  ): Promise<{ ok: boolean; status: number; body: Record<string, unknown> | null }> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          setUploadProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };
      xhr.onload = () => {
        let body: Record<string, unknown> | null = null;
        try {
          body = JSON.parse(xhr.responseText);
        } catch {}
        resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, body });
      };
      xhr.onerror = () => reject(new Error('Network error during document upload.'));
      xhr.send(formData);
    });
  };

  const importDocuments = async (confirmOverwrite = false) => {
    if (uploadStarted.current) return;

    if (files.length === 0 || files.some((file) => !file.name.toLowerCase().endsWith('.pdf'))) {
      setStatus('error');
      setErrorMessage('Select valid tax PDF files (.pdf) to continue.');
      return;
    }
    if (files.length > 5) {
      setStatus('error');
      setErrorMessage('You can import up to 5 PDFs in a single batch.');
      return;
    }
    if (files.some((file) => file.size > 8 * 1024 * 1024)) {
      setStatus('error');
      setErrorMessage('Each PDF must be 8 MB or smaller.');
      return;
    }

    uploadStarted.current = true;
    setStatus('processing');
    setUploadProgress(0);
    setErrorMessage('');
    setWarnings([]);
    setConflict(null);
    router.prefetch('/review');

    try {
      const token = getAuthToken();
      if (!token) throw new Error('Sign in again before uploading documents.');
      const API_URL = getApiBaseUrl();
      const isBatch = files.length > 1;
      const formData = new FormData();
      for (const file of files) {
        formData.append(isBatch ? 'files' : 'file', file);
      }
      if (!isBatch) {
        formData.append('document_type', documentType);
        formData.append('assessment_year', selectedAy);
        if (pdfPassword) formData.append('password', pdfPassword);
        if (confirmOverwrite) formData.append('confirm_overwrite', 'true');
      }

      const url = `${API_URL}/api/upload/form16${isBatch ? '/batch' : ''}`;
      const res = await uploadViaXhr(url, token, formData);

      // Transient password immediately cleared from React state once upload returns
      setPdfPassword('');

      if (!res.ok) {
        const detail = res.body?.detail;
        if (
          res.status === 409 &&
          detail &&
          typeof detail === 'object' &&
          'requires_confirmation' in detail
        ) {
          uploadStarted.current = false;
          setStatus('idle');
          setConflict(detail as unknown as ConflictState);
          return;
        }
        const msg = extractApiError(res.body, res.status, 'Upload failed. Verify your PDF and retry.');
        if (res.status === 400 && msg.toLowerCase().includes('password')) {
          setNeedsPassword(true);
        }
        throw new Error(msg);
      }

      const data = res.body as Record<string, unknown>;
      const parsed = data?.parsed_data as Record<string, unknown> | undefined;
      if (parsed) {
        writeClientStorage('parsedTaxData', JSON.stringify(parsed));
        if (typeof parsed.pan === 'string' && parsed.pan) {
          writeClientStorage('verified_pan', parsed.pan);
        }
      }
      if (Array.isArray(data?.warnings)) {
        setWarnings(data.warnings.map(String));
      }

      setStatus('success');
      notifyWorkflowUpdated();
      setDocsTick((n) => n + 1);
      router.push('/review');
    } catch (error: unknown) {
      uploadStarted.current = false;
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Upload failed. Check your PDF and retry.');
    } finally {
      uploadStarted.current = false;
    }
  };

  const handleDownloadDoc = async (doc: UploadedDoc) => {
    const token = getAuthToken();
    if (!token) return;
    const res = await fetch(`${getApiBaseUrl()}/api/upload/documents/${doc.id}/download`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDeleteDoc = async (docId: number) => {
    const token = getAuthToken();
    if (!token) return;
    const res = await fetch(`${getApiBaseUrl()}/api/upload/documents/${docId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setDocs((prev) => prev.filter((d) => d.id !== docId));
      notifyWorkflowUpdated();
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <Stepper steps={ITR_FILING_STEPS} activeStepIndex={1} />

      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Upload Form 16' }]}
        title="Import your tax documents"
        subtitle={`Upload Form 16, Form 26AS, Salary Slips, or Capital Gains PDFs for ${formatAssessmentYearLabel(selectedAy)}.`}
      />

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Document Upload Panel */}
        <Card className="p-5 sm:p-6 xl:col-span-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-heading text-lg font-bold text-[#092645]">Tax Document Extraction</h2>
                <p className="text-xs text-[#64748B]">Single PDF or up to 5 Form 16s for multi-employer aggregation</p>
              </div>
            </div>
            <Badge variant="navy">AY {selectedAy}</Badge>
          </div>

          {status === 'processing' ? (
            <div role="status" className="flex flex-col items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] px-6 py-10 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#F58220]" aria-hidden="true" />
              <p className="mt-4 font-heading text-base font-bold text-[#092645]">
                {uploadProgress < 100
                  ? `Uploading securely (${uploadProgress}%)…`
                  : `Extracting structured fields from ${files.length} PDF(s)…`}
              </p>
              <div className="mt-3 h-2 w-full max-w-xs overflow-hidden rounded-full bg-[#E2E8F0]">
                <div
                  className="h-full bg-[#F58220] transition-all duration-200"
                  style={{ width: `${Math.max(10, uploadProgress)}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-[#475569]">
                Extracting gross salary, employer TAN, exemptions, deductions, and TDS credited.
              </p>
            </div>
          ) : status === 'success' ? (
            <div className="space-y-4 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-6 py-10 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#15803D]" aria-hidden="true" />
              <h3 className="font-heading text-lg font-bold text-[#092645]">Document extraction complete</h3>
              <p className="text-sm text-[#15803D]">Confirmed by server. Redirecting to Return Review…</p>
              {warnings.length > 0 && (
                <Alert variant="warning" title="Please review validation notes">
                  {warnings.join(' ')}
                </Alert>
              )}
              <Link href="/review" className="btn-primary inline-flex">
                <span>Open Return Review</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {files.length <= 1 && (
                <FormField label="Document Type" htmlFor="doc-type">
                  <Select
                    id="doc-type"
                    value={documentType}
                    onChange={(e) =>
                      setDocumentType(e.target.value as 'Form16' | 'Form26AS' | 'SalarySlip' | 'CapitalGains')
                    }
                  >
                    <option value="Form16">Form 16 (Part A / Part B)</option>
                    <option value="Form26AS">Form 26AS Annual Tax Statement</option>
                    <option value="SalarySlip">Salary Slip / Payslip Summary</option>
                    <option value="CapitalGains">Capital Gains Tax Statement</option>
                  </Select>
                </FormField>
              )}

              <FileDropzone
                files={files}
                onFilesChange={handleFilesChange}
                error={status === 'error' ? errorMessage : undefined}
              />

              {needsPassword && (
                <div className="rounded-xl border border-[#F58220]/40 bg-[#FFF2E6] p-4">
                  <FormField
                    label="PDF Unlock Password (Transient — Never Stored)"
                    htmlFor="pdf-password"
                    hint="Many employer/TRACES Form 16 PDFs use your PAN + DOB (e.g. ABCDE1234F01011990)."
                  >
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 shrink-0 text-[#9A4A07]" aria-hidden="true" />
                      <Input
                        id="pdf-password"
                        type="password"
                        value={pdfPassword}
                        onChange={(e) => setPdfPassword(e.target.value)}
                        placeholder="Enter PDF password"
                        autoComplete="off"
                      />
                    </div>
                  </FormField>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
                <Link href="/review" className="inline-flex min-h-[38px] items-center text-xs font-semibold text-[#092645] underline-offset-4 hover:underline">
                  Enter or edit figures manually instead
                </Link>
                <div className="flex flex-wrap gap-2">
                  {status === 'error' && files.length > 0 && (
                    <Button variant="secondary" onClick={() => void importDocuments(false)}>
                      {needsPassword ? 'Unlock & Retry' : 'Retry Extraction'}
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    disabled={files.length === 0}
                    onClick={() => void importDocuments(false)}
                  >
                    <span>{files.length <= 1 ? `Import ${documentType}` : `Import ${files.length} Form 16s`}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </Card>

        {/* Government Prefill & Document Tips */}
        <div className="flex flex-col gap-5 xl:col-span-5">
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
              <Link
                href="/ais"
                className="inline-flex min-h-[40px] w-full items-center justify-center rounded-lg border border-white/25 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                Or Import Official AIS JSON / CSV
              </Link>
            </div>
          </div>

          <Alert variant="info" title="Multi-employer & duplicate safety">
            TAXVA checks SHA-256 file fingerprints to prevent duplicate Form 16 imports and prompts before overwriting confirmed Review Return data.
          </Alert>
        </div>
      </div>

      {/* Stored Private Document Vault */}
      {docs.length > 0 && (
        <Card className="p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-lg font-bold text-[#092645]">Uploaded Tax Documents Vault</h2>
              <p className="text-xs text-[#64748B]">Private encrypted storage linked strictly to your authenticated account.</p>
            </div>
            <Badge variant="navy">{docs.length} file(s)</Badge>
          </div>
          <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
            <table className="w-full text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F5F7FA] text-xs font-bold uppercase tracking-wider text-[#475569]">
                <tr>
                  <th className="px-4 py-3 text-left">File</th>
                  <th className="px-4 py-3 text-left">Type / AY</th>
                  <th className="px-4 py-3 text-right">Salary / Income</th>
                  <th className="px-4 py-3 text-right">TDS</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {docs.map((doc) => (
                  <tr key={doc.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#092645]">{doc.filename}</p>
                      {doc.employer_name && doc.employer_name !== 'Unknown' && (
                        <p className="text-xs text-[#64748B]">{doc.employer_name}</p>
                      )}
                      {doc.validation_warnings && doc.validation_warnings.length > 0 && (
                        <p className="mt-1 text-xs text-[#B45309]">{doc.validation_warnings[0]}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#475569]">
                      <span className="font-semibold text-[#092645]">{doc.document_type}</span>
                      {doc.assessment_year && <span className="block">AY {doc.assessment_year}</span>}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatINR(doc.gross_salary)}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatINR(doc.tds_deducted)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={doc.status === 'partial' ? 'warning' : 'success'}>
                        {doc.status === 'partial' ? 'Partial — Verify' : 'Extracted'}
                        {doc.confidence_score ? ` (${Math.round(doc.confidence_score * 100)}%)` : ''}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {doc.has_stored_file && (
                          <button
                            type="button"
                            onClick={() => void handleDownloadDoc(doc)}
                            aria-label={`Download ${doc.filename}`}
                            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-md border border-[#E2E8F0] text-[#092645] hover:bg-[#F5F7FA] sm:size-8"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteDoc(doc.id)}
                          aria-label={`Delete ${doc.filename}`}
                          className="inline-flex size-9 cursor-pointer items-center justify-center rounded-md border border-[#E2E8F0] text-[#B91C1C] hover:bg-[#FEF2F2] sm:size-8"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Confirmed Profile Conflict Dialog */}
      <Dialog
        open={Boolean(conflict)}
        onClose={() => setConflict(null)}
        title="Confirmed Return Data Exists"
        description={conflict?.message}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setConflict(null)}>
              Keep Confirmed Figures
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void importDocuments(true)}
            >
              Overwrite &amp; Save Extracted Values
            </Button>
          </div>
        }
      >
        {conflict && (
          <div className="grid gap-4 text-xs sm:grid-cols-2">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-3">
              <p className="font-bold text-[#092645]">Existing Confirmed Draft</p>
              <p className="mt-2">Gross Salary: {formatINR(Number(conflict.existing.gross_salary || 0))}</p>
              <p>Section 80C: {formatINR(Number(conflict.existing.deductions_80c || 0))}</p>
              <p>TDS Deducted: {formatINR(Number(conflict.existing.tds_deducted || 0))}</p>
            </div>
            <div className="rounded-lg border border-[#F58220]/40 bg-[#FFF2E6] p-3">
              <p className="font-bold text-[#092645]">Newly Extracted PDF</p>
              <p className="mt-2">Gross Salary: {formatINR(Number(conflict.extracted.gross_salary || 0))}</p>
              <p>Section 80C: {formatINR(Number(conflict.extracted.deductions_80c || 0))}</p>
              <p>TDS Deducted: {formatINR(Number(conflict.extracted.tds_deducted || 0))}</p>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
