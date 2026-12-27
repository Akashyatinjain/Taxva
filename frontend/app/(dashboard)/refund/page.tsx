'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowLeft, ExternalLink, FileText, RefreshCw } from 'lucide-react';
import { formatAssessmentYearLabel, useSelectedAssessmentYear } from '@/lib/assessmentYear';
import { extractApiError, getApiBaseUrl, getAuthToken } from '@/lib/auth-client';
import { formatINR } from '@/lib/format';
import { Alert, Badge, Button, Card, FormField, Input, PageHeader, Select } from '@/components/ui';

type RefundOverview = {
  assessment_year: string;
  pan_masked: string | null;
  filing_status: string;
  ack_number: string | null;
  ack_source: string | null;
  estimated_refund: number;
  confirmed_refund_amount: number | null;
  confirmed_refund_status: string | null;
  refund_updated_at: string | null;
  provider_configured: boolean;
  history: Array<{
    id: number;
    status: string;
    determined_amount: number | null;
    ack_number: string | null;
    source: string;
    notes: string | null;
    checked_at: string | null;
  }>;
};

export default function RefundPage() {
  const [selectedAy] = useSelectedAssessmentYear();
  const [overview, setOverview] = useState<RefundOverview | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const [manualStatus, setManualStatus] = useState('submitted');
  const [manualAck, setManualAck] = useState('');
  const [manualAmount, setManualAmount] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    const controller = new AbortController();
    fetch(`${getApiBaseUrl()}/api/itr/refund-status?assessment_year=${encodeURIComponent(selectedAy)}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!controller.signal.aborted && data) setOverview(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [selectedAy, reloadTick]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError('');
    setStatusMsg('');
    try {
      const token = getAuthToken();
      if (!token) throw new Error('Sign in required.');
      const res = await fetch(
        `${getApiBaseUrl()}/api/itr/refund-refresh?assessment_year=${encodeURIComponent(selectedAy)}`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractApiError(data, res.status, 'Could not query refund status.'));
      }
      setStatusMsg(data.message || `Status check recorded (${data.source}).`);
      setReloadTick((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refresh refund status.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingManual(true);
    setError('');
    setStatusMsg('');
    try {
      const token = getAuthToken();
      if (!token) throw new Error('Sign in required.');
      const res = await fetch(`${getApiBaseUrl()}/api/itr/refund-manual`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          assessment_year: selectedAy,
          status: manualStatus,
          ack_number: manualAck.trim() || undefined,
          determined_amount: manualAmount ? Number(manualAmount) : undefined,
          notes: manualNotes.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractApiError(data, res.status, 'Unable to save refund status update.'));
      }
      setStatusMsg('Manual portal refund update recorded (tagged as user-reported).');
      setManualNotes('');
      setReloadTick((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save manual status.');
    } finally {
      setSavingManual(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Refund Status' }]}
        title={`Income Tax Refund Status (${formatAssessmentYearLabel(selectedAy)})`}
        subtitle="Track calculated vs CPC-confirmed refund status or log official portal updates."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="sm" loading={refreshing} onClick={() => void handleRefresh()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Check Live Status</span>
            </Button>
            <Link href="/dashboard" className="btn-secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Dashboard</span>
            </Link>
          </div>
        }
      />

      {statusMsg && <Alert variant="info">{statusMsg}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      <Card className="space-y-6 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-5">
          <div className="flex items-start gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#FFF2E6] text-[#9A4A07]">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-heading text-lg font-bold text-[#092645]">Official Refund Tracking</h2>
              <p className="mt-1 text-sm text-[#475569]">
                Distinguishes your draft tax estimate from CPC Bengaluru determined or credited refunds.
              </p>
            </div>
          </div>
          {overview && (
            <Badge variant={overview.filing_status === 'verified' ? 'success' : 'navy'}>
              Filing: {overview.filing_status}
            </Badge>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-4">
            <span className="block text-xs text-[#64748B]">Estimated Refund (Draft Calculation)</span>
            <span className="mt-1 block font-heading text-xl font-extrabold text-[#092645] tabular-nums">
              {formatINR(overview?.estimated_refund ?? 0)}
            </span>
            <span className="mt-1 block text-[11px] text-[#64748B]">Based on TAXVA tax computation</span>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-4">
            <span className="block text-xs text-[#64748B]">CPC / Recorded Refund Status</span>
            <span className="mt-1 block font-heading text-xl font-extrabold text-[#092645] tabular-nums">
              {overview?.confirmed_refund_amount != null ? formatINR(overview.confirmed_refund_amount) : 'Pending'}
            </span>
            <span className="mt-1 block text-[11px] text-[#64748B]">
              {overview?.confirmed_refund_status || 'Awaiting ITD determination'}
            </span>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-4 sm:col-span-2 lg:col-span-1">
            <span className="block text-xs text-[#64748B]">PAN &amp; Acknowledgement</span>
            <span className="mt-1 block break-all font-mono text-sm font-bold text-[#092645]">
              {overview?.ack_number || 'No acknowledgement yet'}
            </span>
            <span className="mt-1 block text-[11px] text-[#64748B]">
              {overview?.pan_masked ? `PAN ${overview.pan_masked}` : 'PAN not linked'}
              {overview?.ack_source ? ` · Source: ${overview.ack_source}` : ''}
            </span>
          </div>
        </div>

        {overview && !overview.provider_configured && (
          <Alert variant="info" title="Live CPC/ERI status integration unavailable">
            Authorized government refund query endpoints are not configured in this environment. Check live status directly on the official Income Tax portal and log confirmed updates below.
          </Alert>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <a
            href="https://www.incometax.gov.in/iec/foportal/"
            target="_blank"
            rel="noreferrer"
            className="btn-primary"
          >
            <span>Open Income Tax Portal</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
          <Link href="/export" className="btn-secondary">
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>View Filing Status &amp; Receipt</span>
          </Link>
        </div>
      </Card>

      {/* Manual Portal Refund Log */}
      <Card className="p-5 sm:p-6">
        <h2 className="font-heading text-base font-bold text-[#092645]">Record Portal Status Update Manually</h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Log updates observed directly on incometax.gov.in (saved with explicit <code className="font-mono">manual_user_entry</code> attribution).
        </p>

        <form onSubmit={handleManualSave} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <FormField label="Portal Status" htmlFor="ref-status">
            <Select id="ref-status" value={manualStatus} onChange={(e) => setManualStatus(e.target.value)}>
              <option value="submitted">Return Submitted</option>
              <option value="everified">e-Verified</option>
              <option value="processing">Under CPC Processing</option>
              <option value="refund_determined">Refund Determined (Sec 143(1))</option>
              <option value="refund_initiated">Refund Initiated</option>
              <option value="refund_credited">Refund Credited to Bank</option>
              <option value="refund_failed">Refund Failed / Demand Raised</option>
            </Select>
          </FormField>
          <FormField label="Ack Number (Optional)" htmlFor="ref-ack">
            <Input id="ref-ack" type="text" value={manualAck} onChange={(e) => setManualAck(e.target.value)} placeholder="Ack No." />
          </FormField>
          <FormField label="Determined Refund (₹)" htmlFor="ref-amt">
            <Input
              id="ref-amt"
              type="number"
              min="0"
              value={manualAmount}
              onChange={(e) => setManualAmount(e.target.value)}
              placeholder="0"
            />
          </FormField>
          <Button type="submit" variant="navy" loading={savingManual}>
            Save Portal Update
          </Button>
        </form>
      </Card>

      {/* Status Check History */}
      {overview && overview.history.length > 0 && (
        <Card className="p-5 sm:p-6">
          <h2 className="mb-3 font-heading text-base font-bold text-[#092645]">Status History</h2>
          <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
            <table className="w-full text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F5F7FA] text-xs font-bold uppercase text-[#475569]">
                <tr>
                  <th className="whitespace-nowrap px-4 py-2.5 text-left">Checked At</th>
                  <th className="whitespace-nowrap px-4 py-2.5 text-left">Status</th>
                  <th className="whitespace-nowrap px-4 py-2.5 text-right">Determined Amt</th>
                  <th className="whitespace-nowrap px-4 py-2.5 text-left">Source</th>
                  <th className="whitespace-nowrap px-4 py-2.5 text-left">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs">
                {overview.history.map((h) => (
                  <tr key={h.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-[#64748B]">
                      {h.checked_at ? new Date(h.checked_at).toLocaleString('en-IN') : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-[#092645]">{h.status}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums">
                      {h.determined_amount != null ? formatINR(h.determined_amount) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[#475569]">{h.source}</td>
                    <td className="px-4 py-2.5 text-[#475569]">{h.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
