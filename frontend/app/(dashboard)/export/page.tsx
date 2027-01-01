'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  FileJson,
  Printer,
  Send,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { formatAssessmentYearLabel, useSelectedAssessmentYear } from '@/lib/assessmentYear';
import { clearDraftStorage, extractApiError, getApiBaseUrl, getAuthToken } from '@/lib/auth-client';
import { fetchFilingStatus } from '@/lib/filing-status';
import { ITR_FILING_STEPS } from '@/lib/filing-steps';
import { useStorageItem } from '@/lib/format';
import { notifyWorkflowUpdated, useWorkflowState } from '@/lib/workflow';
import {
  Alert,
  Badge,
  Button,
  Card,
  FormField,
  Input,
  PageHeader,
  Skeleton,
  Stepper,
  Toast,
  type ToastMessage,
} from '@/components/ui';

interface AckDetails {
  ack_number: string;
  date: string;
  form: string;
  status: string;
  user_reported?: boolean;
}

interface PreflightResult {
  ready: boolean;
  recommended_itr_form: string;
  assessment_year: string;
  selected_regime?: string | null;
  blockers: string[];
  warnings: string[];
  checks: Array<{ label: string; passed: boolean; detail?: string }>;
}

export default function ExportPage() {
  const [selectedAy] = useSelectedAssessmentYear();
  const { workflow, refresh: refreshWorkflow } = useWorkflowState(selectedAy);

  const [downloadStatus, setDownloadStatus] = useState<'idle' | 'downloading' | 'done'>('idle');
  const [pdfDownloading, setPdfDownloading] = useState<string | null>(null);
  const [efileStatus, setEfileStatus] = useState<
    'checking' | 'unavailable' | 'idle' | 'submitting' | 'everify_pending' | 'verified'
  >('checking');
  const [statusCheck, setStatusCheck] = useState(0);
  const [everifyOtp, setEverifyOtp] = useState('');
  const [isEverifying, setIsEverifying] = useState(false);
  const [everifyDeadline, setEverifyDeadline] = useState('');
  const [ackDetails, setAckDetails] = useState<AckDetails | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [filingSimulated, setFilingSimulated] = useState<boolean | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [preflight, setPreflight] = useState<PreflightResult | null>(null);
  const [manualAckInput, setManualAckInput] = useState('');
  const [manualAckDate, setManualAckDate] = useState('');
  const [savingManualAck, setSavingManualAck] = useState(false);
  const toastSeqRef = useRef(0);
  const nextToastId = () => {
    toastSeqRef.current += 1;
    return String(toastSeqRef.current);
  };

  const storedSimFlag = useStorageItem('is_simulated_filing') === 'true';
  const storedPan = useStorageItem('verified_pan');
  const pan = workflow?.pan || storedPan;
  const name = useStorageItem('verified_name', 'Taxpayer') || 'Taxpayer';
  const isSimulated = filingSimulated ?? storedSimFlag;

  const [paymentSuccessTxnid, setPaymentSuccessTxnid] = useState<string | null>();
  const [paymentCheckFailed, setPaymentCheckFailed] = useState(false);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;

    const controller = new AbortController();
    const apiUrl = getApiBaseUrl();
    fetch(`${apiUrl}/api/payment/filing-access?assessment_year=${encodeURIComponent(selectedAy)}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error('Payment status is unavailable.');
        return response.json();
      })
      .then(({ txnid }) => {
        if (!controller.signal.aborted) setPaymentSuccessTxnid(txnid);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPaymentCheckFailed(true);
      });

    fetch(`${apiUrl}/api/itr/preflight?assessment_year=${encodeURIComponent(selectedAy)}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((pf) => {
        if (!controller.signal.aborted && pf) setPreflight(pf);
      })
      .catch(() => {});

    return () => controller.abort();
  }, [selectedAy, statusCheck]);

  useEffect(() => {
    const controller = new AbortController();
    fetchFilingStatus(controller.signal, selectedAy)
      .then((filing) => {
        if (controller.signal.aborted) return;
        if (filing.status === 'submitting') {
          setEfileStatus('submitting');
          return;
        }
        if (filing.status !== 'submitted' && filing.status !== 'everify_pending' && filing.status !== 'verified') {
          setEfileStatus('idle');
          return;
        }

        setFilingSimulated(filing.simulated);
        setEverifyDeadline(filing.verification_deadline || '');
        if (filing.acknowledgement_number) {
          setAckDetails({
            ack_number: filing.acknowledgement_number,
            date: filing.date_of_filing || 'Unavailable',
            form: preflight?.recommended_itr_form || workflow?.recommended_itr_form || 'ITR-1',
            user_reported: Boolean(filing.user_reported_ack),
            status: filing.simulated
              ? 'Demo filing'
              : filing.user_reported_ack
              ? 'User-Reported ACK (Pending Portal Verification)'
              : filing.status === 'verified'
              ? 'Filed & e-Verified'
              : 'e-Verification Pending',
          });
        }
        setEfileStatus(filing.status === 'verified' ? 'verified' : 'everify_pending');
      })
      .catch(() => {
        if (!controller.signal.aborted) setEfileStatus('unavailable');
      });
    return () => controller.abort();
  }, [statusCheck, selectedAy, preflight?.recommended_itr_form, workflow?.recommended_itr_form]);

  const handleDirectEfile = async () => {
    setEfileStatus('submitting');
    setErrorMessage('');

    try {
      const token = getAuthToken();
      const API_URL = getApiBaseUrl();

      const res = await fetch(`${API_URL}/api/itr/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          assessment_year: selectedAy,
          bank_account_id: 'PRIMARY_REFUND_ACC',
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMessage(extractApiError(data, res.status, 'ITR submission failed. Check your return and retry.'));
        setEfileStatus('idle');
        return;
      }

      setEfileStatus('checking');
      setStatusCheck((previous) => previous + 1);
      notifyWorkflowUpdated();
      refreshWorkflow();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Network error during submission. Please retry.');
      setEfileStatus('checking');
      setStatusCheck((previous) => previous + 1);
    }
  };

  const handleEverifySubmit = async () => {
    if (!everifyOtp || everifyOtp.trim().length !== 6) {
      setErrorMessage('Enter a valid 6-digit Aadhaar OTP to complete e-verification.');
      return;
    }

    setIsEverifying(true);
    setErrorMessage('');

    try {
      const token = getAuthToken();
      const API_URL = getApiBaseUrl();

      const res = await fetch(`${API_URL}/api/itr/everify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          otp: everifyOtp.trim(),
          acknowledgement_number: ackDetails?.ack_number,
          pan_number: pan || undefined,
          assessment_year: selectedAy,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.filing_status !== 'verified') {
        setErrorMessage(extractApiError(data, res.status, 'e-Verification failed. Verify the OTP and retry.'));
        setIsEverifying(false);
        return;
      }

      setEfileStatus('checking');
      setStatusCheck((previous) => previous + 1);
      notifyWorkflowUpdated();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Network error during e-verification.');
    } finally {
      setIsEverifying(false);
    }
  };

  const handleResendEverifyOtp = async () => {
    setErrorMessage('');
    try {
      const token = getAuthToken();
      const res = await fetch(`${getApiBaseUrl()}/api/itr/generate-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pan_number: pan }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMessage(extractApiError(data, res.status, 'Failed to resend Aadhaar OTP.'));
      } else {
        setToast({
          id: nextToastId(),
          type: 'success',
          message: 'Aadhaar OTP requested for your registered mobile number.',
        });
      }
    } catch {
      setErrorMessage('Failed to connect to OTP service.');
    }
  };

  const handleDownloadPdf = async (reportType: 'computation' | 'summary' | 'preparation') => {
    setPdfDownloading(reportType);
    setErrorMessage('');
    try {
      const token = getAuthToken();
      if (!token) throw new Error('Sign in to download PDF reports.');
      const res = await fetch(
        `${getApiBaseUrl()}/api/profile/export-pdf?assessment_year=${encodeURIComponent(selectedAy)}&report_type=${reportType}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(extractApiError(err, res.status, 'Could not generate PDF report.'));
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `TAXVA_${reportType}_AY${selectedAy}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setToast({
        id: nextToastId(),
        type: 'success',
        message: `${reportType} PDF report downloaded.`,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to download PDF report.');
    } finally {
      setPdfDownloading(null);
    }
  };

  const handleDownload = async () => {
    setDownloadStatus('downloading');
    setErrorMessage('');
    try {
      const token = getAuthToken();
      const API_URL = getApiBaseUrl();

      const res = await fetch(`${API_URL}/api/profile/export-json?assessment_year=${encodeURIComponent(selectedAy)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDownloadStatus('idle');
        setErrorMessage(extractApiError(data, res.status, 'Failed to export draft JSON. Check preflight checklist.'));
        return;
      }

      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data, null, 2));
      const downloadAnchorNode = document.createElement('a');
      downloadAnchorNode.setAttribute('href', dataStr);
      downloadAnchorNode.setAttribute('download', `ITR-1_AY${selectedAy}_${pan || 'TAX'}.json`);
      document.body.appendChild(downloadAnchorNode);
      downloadAnchorNode.click();
      downloadAnchorNode.remove();

      setDownloadStatus('done');
      notifyWorkflowUpdated();
      setToast({
        id: nextToastId(),
        type: 'success',
        message: 'ITR-1 draft JSON downloaded.',
      });
    } catch {
      setDownloadStatus('idle');
      setErrorMessage('Upload and review your Form 16 data first before exporting JSON.');
    }
  };

  const handleSaveManualAck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualAckInput.trim()) return;
    setSavingManualAck(true);
    setErrorMessage('');
    try {
      const token = getAuthToken();
      const res = await fetch(`${getApiBaseUrl()}/api/itr/manual-ack`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          assessment_year: selectedAy,
          acknowledgement_number: manualAckInput.trim(),
          filed_date: manualAckDate.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractApiError(data, res.status, 'Could not record acknowledgement number.'));
      }
      setManualAckInput('');
      setStatusCheck((p) => p + 1);
      notifyWorkflowUpdated();
      setToast({
        id: nextToastId(),
        type: 'success',
        message: 'User-reported Income Tax Portal acknowledgement saved.',
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save acknowledgement number.');
    } finally {
      setSavingManualAck(false);
    }
  };

  const handleFileAnother = async () => {
    const token = getAuthToken();
    if (token) {
      await fetch(`${getApiBaseUrl()}/api/profile/reset-draft`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    clearDraftStorage();
    notifyWorkflowUpdated();
  };

  return (
    <div className="space-y-6 pb-20">
      <Stepper steps={ITR_FILING_STEPS} activeStepIndex={5} />

      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Checkout', href: '/select-plan' },
          { label: 'File & Export' },
        ]}
        title="Filing options & exports"
        subtitle={`Run preflight checks, export PDF computations / ITR-1 JSON, or submit for ${formatAssessmentYearLabel(selectedAy)}.`}
      />

      {/* Pre-Filing Validation Checklist */}
      {preflight && (
        <Card accent="navy" className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div>
              <h2 className="font-heading text-base font-bold text-[#092645]">Pre-Filing Validation Checklist</h2>
              <p className="text-xs text-[#64748B]">
                Recommended form: <strong>{preflight.recommended_itr_form}</strong> · Selected regime:{' '}
                <strong>{(preflight.selected_regime || 'unselected').toUpperCase()}</strong>
              </p>
            </div>
            <Badge variant={preflight.ready ? 'success' : 'warning'}>
              {preflight.ready ? 'Ready for Filing & Export' : `${(preflight.blockers ?? []).length} Blocker(s)`}
            </Badge>
          </div>
          {(preflight.checks ?? []).length > 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {preflight.checks.map((chk) => (
                <div
                  key={chk.label}
                  className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs ${
                    chk.passed
                      ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#14532D]'
                      : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                  }`}
                >
                  <Check className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${chk.passed ? 'text-[#15803D]' : 'text-[#D97706]'}`} />
                  <div>
                    <p className="font-semibold">{chk.label}</p>
                    {chk.detail && <p className="opacity-85">{chk.detail}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Printable Computation & Summary PDF Reports */}
      <Card className="p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-heading text-base font-bold text-[#092645]">Tax Computation &amp; Summary Reports (PDF)</h2>
            <p className="text-xs text-[#64748B]">
              Generate official PDF breakdowns from your active draft for offline records or CA review.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'computation', label: 'Tax Computation PDF' },
                { id: 'summary', label: 'Income Summary PDF' },
                { id: 'preparation', label: 'Return Preparation Report' },
              ] as const
            ).map((btn) => (
              <Button
                key={btn.id}
                variant="secondary"
                size="sm"
                loading={pdfDownloading === btn.id}
                onClick={() => void handleDownloadPdf(btn.id)}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{btn.label}</span>
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {paymentSuccessTxnid && (
        <Alert
          variant="success"
          title="Live payment confirmed via PayU"
          action={<Badge variant="success">Paid · {paymentSuccessTxnid}</Badge>}
        >
          Your live filing plan payment is verified for AY {selectedAy}. Choose direct submission or ITR-1 JSON download below.
        </Alert>
      )}

      {!paymentSuccessTxnid && workflow?.test_payment_txnid && (
        <Alert variant="warning" title="Test-mode PayU payment detected">
          Transaction <strong>{workflow.test_payment_txnid}</strong> ran in PayU sandbox test mode. Sandbox test payments do not unlock live ITD JSON export or ERI submission — complete live PayU checkout on Select Plan or verify credentials for live mode.
        </Alert>
      )}

      {efileStatus === 'checking' && (
        <div role="status" className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <div className="grid gap-6 md:grid-cols-2">
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        </div>
      )}

      {(efileStatus === 'unavailable' || efileStatus === 'submitting') && (
        <Alert
          variant="info"
          title={efileStatus === 'submitting' ? 'Submission in progress' : 'Status unavailable'}
          action={
            <Button variant="secondary" size="sm" onClick={() => setStatusCheck((prev) => prev + 1)}>
              Refresh Status
            </Button>
          }
        >
          {efileStatus === 'submitting'
            ? 'Your submission is awaiting upstream acknowledgement. Refresh status shortly before retrying.'
            : 'Unable to fetch live filing status right now.'}
        </Alert>
      )}

      {(efileStatus === 'everify_pending' || efileStatus === 'verified') && !ackDetails && (
        <Alert variant="warning">
          An acknowledgement number is unavailable here. Verify the return status directly on the Income Tax portal.
        </Alert>
      )}

      {isSimulated && (
        <Alert variant="warning" title="DEMO DATA — Not filed with the Income Tax Department">
          This filing session is running in simulation mode. No live return has been transmitted to Income Tax Department servers.
        </Alert>
      )}

      {errorMessage && (
        <Alert
          variant="error"
          title="Filing action failed"
          action={
            efileStatus === 'idle' ? (
              <Button variant="danger" size="sm" onClick={handleDirectEfile}>
                Retry Submission
              </Button>
            ) : undefined
          }
        >
          {errorMessage}
        </Alert>
      )}

      {/* E-Verify Pending Card */}
      {efileStatus === 'everify_pending' && ackDetails && (
        <Card className="border-2 border-[#092645] p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-6 sm:flex-row sm:items-center">
            <div className="flex items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#FFF2E6] text-[#9A4A07]">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <Badge variant="warning">Statutory e-Verification Required</Badge>
                <h2 className="mt-2 font-heading text-xl font-extrabold text-[#092645]">
                  {isSimulated ? 'Simulated submission · Demo e-verification pending' : 'Return submitted · e-verification pending'}
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  Under CBDT rules, an ITR becomes valid only after e-verification within 30 days of transmission.
                </p>
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-4 py-2.5 text-left sm:text-right">
              <span className="block text-[11px] text-[#64748B]">Acknowledgement No.</span>
              <span className="font-mono text-sm font-bold text-[#092645]">{ackDetails.ack_number}</span>
            </div>
          </div>

          <div className="mt-5">
            <Alert variant="warning" title="30-Day Verification Window">
              Per CBDT Notification No. 5/2022, verify by{' '}
              <strong>{everifyDeadline || 'within 30 days of submission'}</strong> to avoid the return being treated as invalid.
            </Alert>
          </div>

          <div className="mx-auto mt-6 max-w-md space-y-4">
            <label htmlFor="everify-otp" className="block text-center text-sm font-semibold text-[#092645]">
              Enter 6-digit Aadhaar OTP sent to your registered mobile
            </label>
            <Input
              id="everify-otp"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={everifyOtp}
              onChange={(e) => setEverifyOtp(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="123456"
              className="text-center font-mono text-xl font-bold tracking-[0.4em]"
            />

            <Button
              variant="primary"
              loading={isEverifying}
              loadingText="Verifying with ITD…"
              disabled={everifyOtp.length !== 6}
              onClick={handleEverifySubmit}
              className="w-full"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>e-Verify Return with Aadhaar OTP</span>
            </Button>

            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <span>Did not receive the OTP?</span>
              <button type="button" onClick={handleResendEverifyOtp} className="cursor-pointer font-semibold text-[#092645] underline">
                Resend OTP
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* Verified Success Receipt */}
      {efileStatus === 'verified' && ackDetails && (
        <Card accent="success" className="border-[#15803D] p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-6 sm:flex-row sm:items-center">
            <div className="flex items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#ECFDF5] text-[#15803D]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <Badge variant={isSimulated ? 'warning' : 'success'}>
                  {isSimulated ? 'Demo Result' : 'e-Verification Confirmed'}
                </Badge>
                <h2 className="mt-2 font-heading text-xl font-extrabold text-[#092645]">
                  {isSimulated ? 'Demo verification complete' : 'Your return is e-verified'}
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  {isSimulated
                    ? 'This receipt reflects a simulated test session.'
                    : 'Your return and acknowledgement record are verified.'}
                </p>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Print Receipt</span>
            </Button>
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-5 text-sm sm:grid-cols-2 md:grid-cols-4">
            <div className="min-w-0">
              <dt className="text-xs text-[#64748B]">Taxpayer Name</dt>
              <dd className="mt-0.5 truncate font-bold text-[#092645]">{name}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-[#64748B]">PAN</dt>
              <dd className="mt-0.5 font-mono font-bold text-[#092645]">{pan || 'Not specified'}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Assessment Year</dt>
              <dd className="mt-0.5 font-bold text-[#092645]">{selectedAy}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Status</dt>
              <dd className="mt-0.5 flex items-center gap-1 font-bold text-[#15803D]">
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{isSimulated ? 'Simulated' : 'e-Verified'}</span>
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex flex-col justify-between gap-2 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] p-4 sm:flex-row sm:items-center">
            <div>
              <span className="block text-xs font-medium text-[#15803D]">ITR-V Acknowledgement Number</span>
              <span className="font-mono text-base font-extrabold tracking-wider text-[#092645]">
                {ackDetails.ack_number}
              </span>
            </div>
            <span className="text-xs text-[#14532D]">
              Filed on <strong>{ackDetails.date}</strong>
            </span>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E8F0] pt-5">
            <div className="flex flex-wrap gap-3">
              <Link href="/dashboard" className="btn-navy">
                Back to Dashboard
              </Link>
              {!isSimulated && (
                <Link href="/refund" className="btn-primary">
                  <Activity className="h-4 w-4" aria-hidden="true" />
                  <span>Track Refund Status</span>
                </Link>
              )}
              <Link
                href="/verify-pan"
                onClick={() => void handleFileAnother()}
                className="btn-secondary"
              >
                + File Another Return
              </Link>
            </div>
            <a
              href="https://eportal.incometax.gov.in"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#092645] underline"
            >
              <span>Check on Income Tax Portal</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </Card>
      )}

      {/* Payment Required Notice */}
      {efileStatus === 'idle' && !paymentSuccessTxnid && (
        <Card className="p-6">
          {paymentCheckFailed ? (
            <Alert variant="error">Unable to check payment status. Reload this page to retry.</Alert>
          ) : paymentSuccessTxnid === undefined ? (
            <p role="status" className="text-sm text-[#475569]">
              Checking filing payment access…
            </p>
          ) : (
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-heading text-lg font-bold text-[#092645]">Filing payment required</h2>
                <p className="mt-1 text-sm text-[#475569]">
                  Complete verified live PayU checkout for AY {selectedAy} before submitting your return or exporting ITR-1 JSON.
                </p>
              </div>
              <Link href="/select-plan" className="btn-primary shrink-0">
                Go to Checkout
              </Link>
            </div>
          )}
        </Card>
      )}

      {/* Two Filing Options when Paid */}
      {efileStatus === 'idle' && paymentSuccessTxnid && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card accent="orange" className="flex flex-col justify-between border-[#092645] p-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="grid size-11 place-items-center rounded-lg bg-[#092645] text-[#F58220]">
                  <Send className="h-5 w-5" aria-hidden="true" />
                </span>
                <Badge variant="orange">Direct Submission</Badge>
              </div>
              <div>
                <h2 className="font-heading text-xl font-bold text-[#092645]">Direct e-Filing</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
                  Transmit your validated ITR-1 payload through the configured ERI gateway. Statutory Aadhaar OTP e-verification follows submission.
                </p>
              </div>
            </div>

            <div className="mt-6 border-t border-[#E2E8F0] pt-5">
              <Button variant="primary" onClick={handleDirectEfile} className="w-full">
                <Zap className="h-4 w-4" aria-hidden="true" />
                <span>Submit Return</span>
              </Button>
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-6">
            <div className="space-y-4">
              <span className="grid size-11 place-items-center rounded-lg bg-[#F5F7FA] text-[#092645]">
                <FileJson className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-heading text-xl font-bold text-[#092645]">Download Draft ITR-1 JSON</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
                  Save a copy of your generated ITR-1 draft JSON and verify its contents before uploading offline on the Income Tax portal.
                </p>
              </div>
              <ul className="space-y-2 text-xs text-[#475569] sm:text-sm">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
                  <span>Structured for ITR-1 (Sahaj)</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
                  <span>Includes salary, 80C, and regime computation</span>
                </li>
              </ul>
            </div>

            <div className="mt-6 border-t border-[#E2E8F0] pt-5">
              <Button
                variant="navy"
                loading={downloadStatus === 'downloading'}
                loadingText="Generating JSON…"
                onClick={handleDownload}
                className="w-full"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>{downloadStatus === 'done' ? 'Download ITR-1 JSON Again' : 'Download ITR-1 JSON'}</span>
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Manual Income Tax Portal Submission Tracker */}
      <Card className="p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-heading text-base font-bold text-[#092645]">
              Manual Filing via Official Income Tax Portal (Offline Fallback)
            </h2>
            <p className="mt-1 text-xs text-[#475569]">
              Prefer to file directly at{' '}
              <a
                href="https://eportal.incometax.gov.in"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[#092645] underline"
              >
                eportal.incometax.gov.in
              </a>
              ? Record your actual ITD acknowledgement number below (tagged clearly as user-reported).
            </p>
          </div>
          <a
            href="https://eportal.incometax.gov.in"
            target="_blank"
            rel="noreferrer"
            className="btn-secondary shrink-0 text-xs"
          >
            <span>Open e-Filing Portal</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <form onSubmit={handleSaveManualAck} className="mt-4 grid gap-3 md:grid-cols-3 md:items-end">
          <FormField label="ITD Acknowledgement Number" htmlFor="manual-ack">
            <Input
              id="manual-ack"
              type="text"
              value={manualAckInput}
              onChange={(e) => setManualAckInput(e.target.value.toUpperCase())}
              placeholder="e.g. 948571230456789"
              required
            />
          </FormField>
          <FormField label="Date Filed (Optional)" htmlFor="manual-ack-date">
            <Input
              id="manual-ack-date"
              type="text"
              value={manualAckDate}
              onChange={(e) => setManualAckDate(e.target.value)}
              placeholder="YYYY-MM-DD"
            />
          </FormField>
          <Button type="submit" variant="navy" loading={savingManualAck}>
            Record Acknowledgement
          </Button>
        </form>
      </Card>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
