'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FileJson,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { formatAssessmentYearLabel, useSelectedAssessmentYear } from '@/lib/assessmentYear';
import { extractApiError, getApiBaseUrl, getAuthToken } from '@/lib/auth-client';
import { formatINR } from '@/lib/format';
import { notifyWorkflowUpdated } from '@/lib/workflow';
import {
  Alert,
  Badge,
  Button,
  Card,
  FileDropzone,
  FormField,
  Input,
  PageHeader,
  Select,
} from '@/components/ui';

type AisItem = {
  id: number;
  category: string;
  source_type: string;
  description: string;
  source_name?: string | null;
  reported_amount: number;
  processed_amount: number;
  tds_amount: number;
  transaction_date?: string | null;
  reconciliation_status: string;
};

type ReconciliationSummary = {
  categories: Array<{ category: string; count: number; reported_total: number; tds_total: number }>;
  totals: { salary: number; interest: number; dividend: number; capital_gains: number; tds_tcs: number };
  issues: Array<{ type: string; category: string; message: string; ais_amount: number; draft_amount: number }>;
};

export default function AISUploadPage() {
  const [selectedAy] = useSelectedAssessmentYear();
  const [files, setFiles] = useState<File[]>([]);
  const [sourceType, setSourceType] = useState<'ais_json' | 'ais_csv' | 'ais_pdf' | 'tis' | 'form_26as'>('ais_json');
  const [pdfPassword, setPdfPassword] = useState('');
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string>();
  const [statusMsg, setStatusMsg] = useState<string>();

  const [records, setRecords] = useState<AisItem[]>([]);
  const [recon, setRecon] = useState<ReconciliationSummary | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [applying, setApplying] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    const controller = new AbortController();
    const qs = new URLSearchParams({
      assessment_year: selectedAy,
      category: categoryFilter,
    });
    if (searchQuery.trim()) qs.set('search', searchQuery.trim());
    fetch(`${getApiBaseUrl()}/api/ais?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (controller.signal.aborted || !data) return;
        setRecords(Array.isArray(data.records) ? data.records : []);
        setRecon(data.reconciliation || null);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [selectedAy, categoryFilter, searchQuery, reloadTick]);

  const handleImport = async () => {
    const file = files[0];
    if (!file) return;
    const token = getAuthToken();
    if (!token) {
      setError('Sign in before importing AIS/TIS statements.');
      return;
    }

    setImporting(true);
    setError(undefined);
    setStatusMsg(undefined);

    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('source_type', sourceType);
      fd.append('assessment_year', selectedAy);
      fd.append('replace_existing', 'true');
      if (pdfPassword) fd.append('password', pdfPassword);

      const res = await fetch(`${getApiBaseUrl()}/api/ais/import`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      setPdfPassword('');
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractApiError(data, res.status, 'Could not parse uploaded AIS/TIS/26AS file.'));
      }
      setStatusMsg(data.message || `Imported ${data.imported_count} AIS/TIS transactions.`);
      setFiles([]);
      setSelectedIds([]);
      setReloadTick((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse AIS/TIS file.');
    } finally {
      setImporting(false);
    }
  };

  const handleApplyAction = async (action: 'apply' | 'ignore') => {
    if (selectedIds.length === 0) return;
    setApplying(true);
    setError(undefined);
    setStatusMsg(undefined);
    try {
      const token = getAuthToken();
      const res = await fetch(`${getApiBaseUrl()}/api/ais/apply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          assessment_year: selectedAy,
          record_ids: selectedIds,
          action,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractApiError(data, res.status, 'Unable to update selected AIS records.'));
      }
      setStatusMsg(data.message);
      setSelectedIds([]);
      notifyWorkflowUpdated();
      setReloadTick((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setApplying(false);
    }
  };

  const handleDownloadCsv = async () => {
    const token = getAuthToken();
    if (!token) return;
    const res = await fetch(`${getApiBaseUrl()}/api/ais/report?assessment_year=${encodeURIComponent(selectedAy)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TAXVA_AIS_Reconciliation_AY_${selectedAy}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const toggleAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(records.map((r) => r.id));
    } else {
      setSelectedIds([]);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'AIS Preview' }]}
        title={`AIS / TIS & 26AS Reconciliation (${formatAssessmentYearLabel(selectedAy)})`}
        subtitle="Upload official AIS JSON, CSV, or TIS/26AS PDF files downloaded from incometax.gov.in to reconcile against your active draft."
        actions={
          records.length > 0 ? (
            <Button variant="secondary" size="sm" onClick={() => void handleDownloadCsv()}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export CSV Report</span>
            </Button>
          ) : undefined
        }
      />

      {statusMsg && <Alert variant="success">{statusMsg}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      <div className="grid gap-6 xl:grid-cols-12">
        <Card className="space-y-5 p-5 sm:p-6 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
                <FileJson className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-heading text-lg font-bold text-[#092645]">Official AIS / TIS / 26AS Importer</h2>
                <p className="text-xs text-[#64748B]">Categorizes salary, interest, dividends, securities &amp; TDS</p>
              </div>
            </div>
            <Badge variant="navy">AY {selectedAy}</Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Statement Source Type" htmlFor="ais-source">
              <Select
                id="ais-source"
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as typeof sourceType)}
              >
                <option value="ais_json">Official AIS JSON Export (.json)</option>
                <option value="ais_csv">AIS CSV Statement (.csv)</option>
                <option value="ais_pdf">AIS / TIS PDF (.pdf)</option>
                <option value="form_26as">Form 26AS PDF (.pdf)</option>
              </Select>
            </FormField>
            <FormField label="PDF Password (Only if encrypted)" htmlFor="ais-pwd">
              <Input
                id="ais-pwd"
                type="password"
                value={pdfPassword}
                onChange={(e) => setPdfPassword(e.target.value)}
                placeholder="Optional (never saved)"
                autoComplete="off"
              />
            </FormField>
          </div>

          <FileDropzone
            files={files}
            onFilesChange={(next) => {
              setFiles(next);
              setError(undefined);
            }}
            accept=".json,.csv,.pdf,application/json,text/csv,application/pdf"
            multiple={false}
            maxFiles={1}
            maxBytesPerFile={10 * 1024 * 1024}
            formatLabel="Official AIS .json, .csv, or .pdf"
            sizeLabel="Up to 10 MB"
          />

          <div className="flex flex-wrap justify-between gap-3 border-t border-[#E2E8F0] pt-4">
            <Link href="/review" className="btn-secondary">
              Open Return Review
            </Link>
            <Button
              type="button"
              variant="primary"
              loading={importing}
              disabled={files.length === 0}
              onClick={() => void handleImport()}
            >
              <span>Import &amp; Reconcile Statement</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </Card>

        <div className="flex flex-col justify-between rounded-xl border border-[#153B60] bg-[#092645] bg-grid-navy p-6 text-white xl:col-span-5">
          <div>
            <span className="grid size-10 place-items-center rounded-lg bg-[#F58220] text-[#092645]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 font-heading text-xl font-bold">How to download official AIS JSON</h2>
            <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300 list-decimal pl-4">
              <li>Sign in at incometax.gov.in using your PAN and password.</li>
              <li>Open Services → Annual Information Statement (AIS).</li>
              <li>Select Financial Year matching AY {selectedAy} and choose Download → AIS JSON / TIS PDF.</li>
              <li>Upload the downloaded file here for safe draft comparison — TAXVA never stores ITD credentials.</li>
            </ol>
          </div>
          <div className="mt-6 space-y-2">
            <a
              href="https://www.incometax.gov.in/iec/foportal/"
              target="_blank"
              rel="noreferrer"
              className="btn-primary w-full"
            >
              <span>Open Income Tax Portal</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>

      {/* Category Totals & Discrepancy Alerts */}
      {recon && records.length > 0 && (
        <>
          <div className="grid divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(9,38,69,0.04)] sm:grid-cols-2 sm:divide-x xl:grid-cols-5 xl:divide-y-0">
            {[
              { label: 'AIS Salary', value: recon.totals.salary },
              { label: 'Interest Income', value: recon.totals.interest },
              { label: 'Dividend Income', value: recon.totals.dividend },
              { label: 'Securities / CG Value', value: recon.totals.capital_gains },
              { label: 'Reported TDS / TCS', value: recon.totals.tds_tcs },
            ].map((stat) => (
              <div key={stat.label} className="p-4">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B]">{stat.label}</span>
                <span className="mt-1.5 block font-heading text-lg font-extrabold text-[#092645] tabular-nums">
                  {formatINR(stat.value)}
                </span>
              </div>
            ))}
          </div>

          {recon.issues.length > 0 && (
            <div className="space-y-2">
              {recon.issues.map((iss, idx) => (
                <Alert key={`${iss.type}-${idx}`} variant="warning" title={`Reconciliation Alert (${iss.category})`}>
                  {iss.message}
                </Alert>
              ))}
            </div>
          )}

          {/* Transactions Table with Selective Import */}
          <Card className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#64748B]" />
                  <Input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search description or source..."
                    className="w-full pl-9"
                  />
                </div>
                <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                  <option value="all">All Categories</option>
                  <option value="salary">Salary</option>
                  <option value="interest">Interest</option>
                  <option value="dividend">Dividend</option>
                  <option value="capital_gains">Capital Gains / Securities</option>
                  <option value="tds_tcs">TDS / TCS</option>
                  <option value="high_value">High-Value Transactions</option>
                  <option value="other">Other</option>
                </Select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={selectedIds.length === 0 || applying}
                  onClick={() => void handleApplyAction('ignore')}
                >
                  Ignore Selected ({selectedIds.length})
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  loading={applying}
                  disabled={selectedIds.length === 0}
                  onClick={() => void handleApplyAction('apply')}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Confirm &amp; Import to Draft ({selectedIds.length})</span>
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
              <table className="table-ledger">
                <thead>
                  <tr>
                    <th className="px-3 py-3 text-left">
                      <input
                        type="checkbox"
                        aria-label="Select all AIS records"
                        checked={records.length > 0 && selectedIds.length === records.length}
                        onChange={(e) => toggleAll(e.target.checked)}
                      />
                    </th>
                    <th className="whitespace-nowrap px-3 py-3 text-left">Category</th>
                    <th className="px-3 py-3 text-left">Description &amp; Source</th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">Reported</th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">Processed</th>
                    <th className="whitespace-nowrap px-3 py-3 text-right">TDS</th>
                    <th className="whitespace-nowrap px-3 py-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {records.map((rec) => (
                    <tr key={rec.id}>
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          aria-label={`Select ${rec.description}`}
                          checked={selectedIds.includes(rec.id)}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedIds((p) => [...p, rec.id]);
                            else setSelectedIds((p) => p.filter((x) => x !== rec.id));
                          }}
                        />
                      </td>
                      <td className="px-3 py-2.5 text-xs font-semibold text-[#092645] uppercase">{rec.category}</td>
                      <td className="px-3 py-2.5 text-xs">
                        <p className="font-semibold text-[#092645]">{rec.description}</p>
                        {rec.source_name && <p className="text-[#64748B]">{rec.source_name}</p>}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                        {formatINR(rec.reported_amount)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {formatINR(rec.processed_amount)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {formatINR(rec.tds_amount)}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          variant={
                            rec.reconciliation_status === 'confirmed'
                              ? 'success'
                              : rec.reconciliation_status === 'ignored'
                              ? 'neutral'
                              : 'orange'
                          }
                        >
                          {rec.reconciliation_status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
