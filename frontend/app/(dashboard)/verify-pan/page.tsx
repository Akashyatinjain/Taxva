'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  Loader2,
  MessageSquare,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
  FormField,
  Input,
  PageHeader,
  Select,
  Stepper,
} from '@/components/ui';
import { ITR_FILING_STEPS } from '@/lib/filing-steps';
import {
  formatAssessmentYearLabel,
  SUPPORTED_ASSESSMENT_YEARS,
  useSelectedAssessmentYear,
} from '@/lib/assessmentYear';
import { extractApiError, getApiBaseUrl, getAuthToken } from '@/lib/auth-client';
import { useStorageItem, writeClientStorage } from '@/lib/format';
import { notifyWorkflowUpdated } from '@/lib/workflow';

type FlowStep = 'pan_input' | 'itd_otp' | 'prefilling';
type PanState =
  | 'not_verified'
  | 'format_validated'
  | 'verification_pending'
  | 'provider_verified'
  | 'verification_failed'
  | 'provider_unavailable';

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

function validateDob(dobStr: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dobStr.trim());
  if (!m) return 'Enter Date of Birth in DD/MM/YYYY format.';
  const day = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const year = parseInt(m[3], 10);
  const dt = new Date(year, month - 1, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day ||
    year < 1920 ||
    dt > new Date()
  ) {
    return 'Enter a valid calendar Date of Birth (cannot be in the future).';
  }
  return null;
}

const PAN_STATE_BADGES: Record<PanState, { label: string; variant: 'neutral' | 'orange' | 'navy' | 'success' | 'warning' | 'error' }> = {
  not_verified: { label: 'Not Verified', variant: 'neutral' },
  format_validated: { label: 'Format Validated (Test/Manual)', variant: 'orange' },
  verification_pending: { label: 'Verification Pending', variant: 'navy' },
  provider_verified: { label: 'Government / Provider Verified', variant: 'success' },
  verification_failed: { label: 'Verification Failed', variant: 'error' },
  provider_unavailable: { label: 'Manual Fallback (Provider Unavailable)', variant: 'warning' },
};

export default function StartFilingWorkflowPage() {
  const router = useRouter();
  const [selectedAy, setSelectedAy] = useSelectedAssessmentYear();

  const storedPan = useStorageItem('verified_pan');
  const storedName = useStorageItem('verified_name');

  const [currentStep, setCurrentStep] = useState<FlowStep>('pan_input');
  const [panInput, setPanInput] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState<string | null>(null);
  const [dob, setDob] = useState('');
  const [taxpayerCategory, setTaxpayerCategory] = useState<'individual' | 'huf'>('individual');
  const [residentialStatus, setResidentialStatus] = useState<'resident' | 'nri'>('resident');
  const [panState, setPanState] = useState<PanState>('not_verified');
  const [panSource, setPanSource] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string>('');
  const [itdOtp, setItdOtp] = useState(['', '', '', '', '', '']);

  const panNumber = panInput ?? storedPan;
  const setPanNumber = (val: string) => setPanInput(val);
  const nameAsPerPan = nameInput ?? (storedName && storedName !== 'Taxpayer' ? storedName : '');
  const setNameAsPerPan = (val: string) => setNameInput(val);

  const [loading, setLoading] = useState(false);
  const [otpResending, setOtpResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [supportOpen, setSupportOpen] = useState(false);
  const [resendTimer, setResendTimer] = useState(150);

  const itdRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    const controller = new AbortController();
    fetch(`${getApiBaseUrl()}/api/itr/pan-status`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || controller.signal.aborted) return;
        if (data.pan) {
          setPanInput(data.pan);
          writeClientStorage('verified_pan', data.pan);
        }
        if (data.dob) setDob(data.dob);
        if (data.taxpayer_category === 'huf' || data.taxpayer_category === 'individual') {
          setTaxpayerCategory(data.taxpayer_category);
        }
        if (data.residential_status === 'nri' || data.residential_status === 'resident') {
          setResidentialStatus(data.residential_status);
        }
        if (data.status && data.status in PAN_STATE_BADGES) {
          setPanState(data.status as PanState);
        }
        if (data.source) setPanSource(data.source);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (currentStep !== 'itd_otp' || resendTimer <= 0) return;
    const interval = setInterval(() => {
      setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [currentStep, resendTimer]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleOtpChange = (val: string, index: number) => {
    const digit = val.replace(/[^0-9]/g, '').slice(-1);
    const next = [...itdOtp];
    next[index] = digit;
    setItdOtp(next);
    if (digit && index < 5) {
      itdRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    if (e.key === 'Backspace' && !itdOtp[index] && index > 0) {
      itdRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setItdOtp(next);
    itdRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handlePanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusNote('');

    const cleanPan = panNumber.trim().toUpperCase();
    if (!PAN_REGEX.test(cleanPan)) {
      setErrorMessage('Enter a valid 10-character PAN in the format ABCDE1234F.');
      return;
    }

    const dobErr = validateDob(dob);
    if (dobErr) {
      setErrorMessage(dobErr);
      return;
    }

    setLoading(true);
    setPanState('verification_pending');
    try {
      const token = getAuthToken();
      const API_URL = getApiBaseUrl();

      const res = await fetch(`${API_URL}/api/itr/verify-pan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          pan_number: cleanPan,
          name: nameAsPerPan.trim() || 'Taxpayer',
          dob: dob.trim(),
          assessment_year: selectedAy,
          taxpayer_category: taxpayerCategory,
          residential_status: residentialStatus,
          allow_manual_fallback: true,
          otp: '',
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPanState('verification_failed');
        setErrorMessage(extractApiError(data, res.status, 'PAN verification failed. Check your PAN and date of birth.'));
        return;
      }

      writeClientStorage('verified_pan', cleanPan);
      const displayName = data.name || nameAsPerPan.trim();
      if (displayName) {
        writeClientStorage('verified_name', displayName);
      }
      if (data.simulated) {
        writeClientStorage('is_simulated_filing', 'true');
      } else {
        writeClientStorage('is_simulated_filing', null);
      }

      const nextState = (data.verification_state || data.status || 'format_validated') as PanState;
      setPanState(nextState in PAN_STATE_BADGES ? nextState : 'format_validated');
      setStatusNote(data.message || '');
      notifyWorkflowUpdated();

      if (nextState === 'provider_unavailable') {
        // Provider offline / unconfigured: draft identity saved cleanly, no fake OTP needed
        return;
      }

      const otpRes = await fetch(`${API_URL}/api/itr/generate-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pan_number: cleanPan }),
      });

      if (!otpRes.ok) {
        const otpErr = await otpRes.json().catch(() => ({}));
        setStatusNote(
          extractApiError(otpErr, otpRes.status, 'PAN saved to your draft. ITD prefill OTP is currently unavailable; proceed to Form 16 upload.'),
        );
        return;
      }

      const otpData = await otpRes.json().catch(() => ({}));
      if (otpData.simulated) {
        writeClientStorage('is_simulated_filing', 'true');
      }

      setResendTimer(150);
      setCurrentStep('itd_otp');
    } catch (err: unknown) {
      setPanState('verification_failed');
      setErrorMessage(err instanceof Error ? err.message : 'Network error during PAN verification. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setOtpResending(true);
    setErrorMessage('');
    try {
      const token = getAuthToken();
      const res = await fetch(`${getApiBaseUrl()}/api/itr/generate-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pan_number: panNumber.trim().toUpperCase() }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMessage(extractApiError(data, res.status, 'Unable to resend ITD OTP right now.'));
        return;
      }
      setResendTimer(150);
    } catch {
      setErrorMessage('Network error while requesting a new OTP.');
    } finally {
      setOtpResending(false);
    }
  };

  const handleItdPrefill = async () => {
    setErrorMessage('');
    const fullItdOtp = itdOtp.join('');
    if (fullItdOtp.length < 6) {
      setErrorMessage('Enter the 6-digit OTP to authorize prefill.');
      return;
    }

    setLoading(true);
    setCurrentStep('prefilling');

    try {
      const token = getAuthToken();
      const API_URL = getApiBaseUrl();

      const res = await fetch(`${API_URL}/api/itr/prefill`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          pan_number: panNumber.trim().toUpperCase(),
          otp: fullItdOtp,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setErrorMessage(extractApiError(errData, res.status, 'Could not verify OTP or fetch prefill data.'));
        setCurrentStep('itd_otp');
        setLoading(false);
        return;
      }

      const data = await res.json();
      if (data.simulated) {
        writeClientStorage('is_simulated_filing', 'true');
      } else {
        writeClientStorage('is_simulated_filing', null);
      }

      writeClientStorage(
        'parsedTaxData',
        JSON.stringify({
          gross_salary: data.gross_salary || 0,
          deductions_80c: data.deductions_80c || 0,
          tds_deducted: data.tds_deducted || 0,
          employer_name: data.employer_name || '',
          capital_gains: data.capital_gains || 0,
          other_income: (data.interest_income || 0) + (data.dividend_income || 0),
          pan: panNumber.trim().toUpperCase(),
          itr1_eligible: data.itr1_eligible !== false,
          simulated: Boolean(data.simulated),
        }),
      );
      notifyWorkflowUpdated();
      router.push('/review');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to reach ITD data service.');
      setCurrentStep('itd_otp');
      setLoading(false);
    }
  };

  const handleSkip = () => {
    const clean = panNumber.trim().toUpperCase();
    if (clean) {
      writeClientStorage('verified_pan', clean);
    }
    notifyWorkflowUpdated();
    router.push('/upload');
  };

  return (
    <div className="space-y-6 pb-16">
      <Stepper steps={ITR_FILING_STEPS} activeStepIndex={0} />

      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Verify PAN' }]}
        title={
          currentStep === 'pan_input'
            ? 'Verify your PAN details'
            : currentStep === 'itd_otp'
            ? 'Authorize ITD prefill OTP'
            : 'Importing tax records'
        }
        subtitle={`Step 1 of your ${formatAssessmentYearLabel(selectedAy)} preparation flow. Or skip straight to Form 16 PDF upload.`}
        actions={
          <Button variant="secondary" size="sm" onClick={() => setSupportOpen(true)}>
            <MessageSquare className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
            <span>Verification Help</span>
          </Button>
        }
      />

      <Card accent="navy" className="overflow-hidden">
        <div className="grid xl:grid-cols-12">
          {/* Left Navy Guidance Panel */}
          <div className="flex flex-col justify-between bg-[#092645] bg-grid-navy p-5 text-white sm:p-8 xl:col-span-5">
            <div className="space-y-6">
              {currentStep === 'pan_input' ? (
                <>
                  {/* PAN Visual Reference */}
                  <div className="mx-auto aspect-[1.58/1] w-full max-w-xs rounded-xl border border-white/20 bg-white p-4 text-[#092645] shadow-lg">
                    <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                      <div>
                        <p className="font-hindi text-[10px] font-bold text-[#092645]">आयकर विभाग</p>
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-[#64748B]">
                          Income Tax Department
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-hindi text-[10px] font-bold text-[#092645]">भारत सरकार</p>
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-[#64748B]">
                          Govt. of India
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="space-y-2">
                        <div>
                          <span className="block text-[9px] uppercase text-[#64748B]">Permanent Account Number</span>
                          <span className="font-mono text-sm font-bold tracking-widest text-[#092645]">
                            {panNumber ? panNumber.toUpperCase() : 'ABCDE1234F'}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[9px] uppercase text-[#64748B]">Date of Birth</span>
                          <span className="font-mono text-xs font-semibold text-[#475569]">{dob || 'DD/MM/YYYY'}</span>
                        </div>
                      </div>
                      <div className="grid size-12 shrink-0 place-items-center rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] text-[#092645]">
                        <UserCheck className="h-6 w-6 text-[#153B60]" aria-hidden="true" />
                      </div>
                    </div>

                    <p className="font-hindi mt-3 text-[9px] text-[#64748B]">हस्ताक्षर / Signature</p>
                  </div>

                  <div className="space-y-3">
                    <h2 className="font-heading text-base font-bold text-white">Why PAN verification matters</h2>
                    <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F58220]" aria-hidden="true" />
                        <span>Confirms taxpayer identity for ITR-1 draft export and filing status checks.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F58220]" aria-hidden="true" />
                        <span>Checks whether ITD Aadhaar OTP prefill is available in your environment.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F58220]" aria-hidden="true" />
                        <span>Matches multi-employer Form 16 PDFs to the same individual PAN.</span>
                      </li>
                    </ul>
                  </div>
                </>
              ) : (
                <div className="space-y-5">
                  <div className="mx-auto flex aspect-[1.58/1] w-full max-w-xs flex-col items-center justify-center rounded-xl border border-white/15 bg-[#153B60] p-5 text-center">
                    <span className="grid size-14 place-items-center rounded-xl bg-[#092645] text-[#F58220]">
                      <Building2 className="h-7 w-7" aria-hidden="true" />
                    </span>
                    <p className="mt-3 font-heading text-sm font-bold text-white">ITD Prefill Authorization</p>
                    <p className="mt-1 text-xs text-slate-300">Single-session OTP check for PAN {panNumber.toUpperCase()}</p>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">
                    When government prefill endpoints are configured, OTP authorization fetches Form 26AS and AIS salary &amp; TDS fields into your draft.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-4 text-xs text-slate-300">
              <span>Use OTPs only in active sessions.</span>
              <Link href="/trust" className="inline-flex min-h-[36px] items-center font-semibold text-white underline-offset-4 hover:underline">
                Security &amp; Privacy
              </Link>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="flex flex-col justify-center p-5 sm:p-10 xl:col-span-7">
            {currentStep === 'pan_input' && (
              <form onSubmit={handlePanSubmit} className="mx-auto w-full max-w-md space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-heading text-xl font-bold text-[#092645] sm:text-2xl">Enter PAN details</h2>
                    <p className="mt-1 text-sm text-[#475569]">
                      Verify identity &amp; taxpayer profile or skip directly to upload your Form 16 PDFs.
                    </p>
                  </div>
                  <Badge variant={PAN_STATE_BADGES[panState].variant}>
                    {PAN_STATE_BADGES[panState].label}
                  </Badge>
                </div>

                {errorMessage && (
                  <Alert variant="error" title="Verification error">
                    {errorMessage}
                  </Alert>
                )}

                {statusNote && (
                  <Alert variant="info" title={panSource ? `Status (${panSource})` : 'Verification status'}>
                    <div className="space-y-2">
                      <p>{statusNote}</p>
                      <Button type="button" variant="primary" size="sm" onClick={() => router.push('/upload')}>
                        <span>Continue to Step 2 (Upload Form 16)</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </Alert>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Assessment Year" htmlFor="pan-ay">
                    <Select
                      id="pan-ay"
                      value={selectedAy}
                      onChange={(e) => {
                        setSelectedAy(e.target.value);
                        notifyWorkflowUpdated();
                      }}
                    >
                      {SUPPORTED_ASSESSMENT_YEARS.map((ay) => (
                        <option key={ay} value={ay}>
                          {formatAssessmentYearLabel(ay)}
                        </option>
                      ))}
                    </Select>
                  </FormField>

                  <FormField label="Residential Status" htmlFor="pan-res">
                    <Select
                      id="pan-res"
                      value={residentialStatus}
                      onChange={(e) => setResidentialStatus(e.target.value as 'resident' | 'nri')}
                    >
                      <option value="resident">Resident Indian (ROR / RNOR)</option>
                      <option value="nri">Non-Resident (NRI — Sec 87A N/A)</option>
                    </Select>
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="PAN Card Number" htmlFor="pan-input" hint="10 chars (e.g. ABCDE1234F)" required>
                    <Input
                      id="pan-input"
                      type="text"
                      maxLength={10}
                      placeholder="ABCDE1234F"
                      value={panNumber}
                      onChange={(e) => setPanNumber(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      className="font-mono uppercase tracking-wider"
                      required
                    />
                  </FormField>

                  <FormField label="Taxpayer Category" htmlFor="pan-cat">
                    <Select
                      id="pan-cat"
                      value={taxpayerCategory}
                      onChange={(e) => setTaxpayerCategory(e.target.value as 'individual' | 'huf')}
                    >
                      <option value="individual">Individual (ITR-1 / ITR-2)</option>
                      <option value="huf">HUF (Specialist ITR-2)</option>
                    </Select>
                  </FormField>
                </div>

                {residentialStatus === 'nri' || taxpayerCategory === 'huf' ? (
                  <Alert variant="warning">
                    Non-residents and HUF taxpayers are not eligible for ITR-1 (Sahaj) or Section 87A rebate. You can still prepare draft figures before specialist review.
                  </Alert>
                ) : null}

                <FormField label="Name as per PAN (Optional)" htmlFor="pan-name">
                  <Input
                    id="pan-name"
                    type="text"
                    placeholder="Full name as printed on PAN"
                    value={nameAsPerPan}
                    onChange={(e) => setNameAsPerPan(e.target.value)}
                  />
                </FormField>

                <FormField label="Date of Birth" htmlFor="pan-dob" hint="Enter in DD/MM/YYYY format" required>
                  <Input
                    id="pan-dob"
                    type="text"
                    placeholder="DD/MM/YYYY"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    required
                  />
                </FormField>

                <div className="space-y-3 pt-1">
                  <Button
                    type="submit"
                    variant="primary"
                    loading={loading}
                    loadingText="Verifying PAN…"
                    disabled={panNumber.trim().length < 10 || !dob.trim()}
                    className="w-full"
                  >
                    <span>Verify &amp; Continue</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>

                  <Button type="button" variant="secondary" onClick={handleSkip} className="w-full">
                    Skip to Form 16 Upload
                  </Button>
                </div>
              </form>
            )}

            {currentStep === 'itd_otp' && (
              <div className="mx-auto w-full max-w-md space-y-6">
                <div className="space-y-2">
                  <Badge variant="success">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>PAN Verification Successful</span>
                  </Badge>
                  <h2 className="font-heading text-xl font-bold text-[#092645] sm:text-2xl">
                    Enter 6-digit ITD OTP
                  </h2>
                  <p className="text-sm text-[#475569]">
                    Enter the OTP sent to your Aadhaar/ITD registered mobile number.{' '}
                    <button
                      type="button"
                      onClick={() => setCurrentStep('pan_input')}
                      className="cursor-pointer font-semibold text-[#092645] underline"
                    >
                      Change PAN
                    </button>
                  </p>
                </div>

                {errorMessage && <Alert variant="error">{errorMessage}</Alert>}

                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#475569]">6-Digit OTP</p>
                  <div className="grid max-w-[330px] grid-cols-6 gap-1.5 sm:gap-2.5">
                    {itdOtp.map((digit, idx) => (
                      <input
                        key={`itd-${idx}`}
                        ref={(el) => {
                          itdRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        aria-label={`OTP digit ${idx + 1} of 6`}
                        value={digit}
                        onChange={(e) => handleOtpChange(e.target.value, idx)}
                        onKeyDown={(e) => handleOtpKeyDown(e, idx)}
                        onPaste={handleOtpPaste}
                        className="h-12 w-full min-w-0 rounded-lg border border-[#E2E8F0] bg-white text-center font-mono text-lg font-bold text-[#092645] focus:border-[#092645] focus:ring-2 focus:ring-[#092645]/15 focus:outline-none sm:h-14"
                      />
                    ))}
                  </div>
                  <p className="mt-2.5 text-xs text-[#64748B]">
                    {resendTimer > 0 ? (
                      <span>Resend available in {formatTimer(resendTimer)}</span>
                    ) : (
                      <button
                        type="button"
                        disabled={otpResending}
                        onClick={handleResendOtp}
                        className="cursor-pointer font-semibold text-[#092645] underline disabled:opacity-50"
                      >
                        {otpResending ? 'Sending new OTP…' : 'Resend OTP'}
                      </button>
                    )}
                  </p>
                </div>

                <div className="space-y-3">
                  <Button type="button" variant="primary" loading={loading} loadingText="Fetching prefill…" onClick={handleItdPrefill} className="w-full">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>Authorize &amp; Prefill</span>
                  </Button>
                  <Button type="button" variant="secondary" onClick={handleSkip} className="w-full">
                    Skip &amp; Upload Form 16 Manually
                  </Button>
                </div>
              </div>
            )}

            {currentStep === 'prefilling' && (
              <div className="mx-auto max-w-sm space-y-6 py-10 text-center" role="status">
                <div className="mx-auto flex items-center justify-center gap-4">
                  <span className="grid size-14 place-items-center rounded-xl bg-[#092645] text-white">
                    <Building2 className="h-7 w-7" aria-hidden="true" />
                  </span>
                  <Loader2 className="h-6 w-6 animate-spin text-[#F58220]" aria-hidden="true" />
                  <span className="grid size-14 place-items-center rounded-xl bg-[#FFF2E6] text-[#9A4A07]">
                    <FileText className="h-7 w-7" aria-hidden="true" />
                  </span>
                </div>
                <div>
                  <h2 className="font-heading text-xl font-bold text-[#092645]">Syncing prefill data</h2>
                  <p className="mt-1.5 text-sm text-[#475569]">
                    Retrieving salary, TDS, and deduction details into your review workspace…
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>

      <Dialog
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        title="PAN & Prefill Help"
        description="Answers to common verification questions."
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setSupportOpen(false)}>
              Close
            </Button>
            <Link href="/chat" onClick={() => setSupportOpen(false)} className="btn-primary min-h-[38px] px-4 py-2 text-xs">
              Open AI Tax Studio
            </Link>
          </div>
        }
      >
        <div className="space-y-3 text-sm text-[#475569]">
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-3.5">
            <p className="font-heading text-xs font-bold text-[#092645]">Not receiving an ITD OTP?</p>
            <p className="mt-1 text-xs leading-relaxed">
              OTPs go to the mobile number linked with your Aadhaar and PAN on the Income Tax portal. If ERI prefill is not configured, you can skip directly to Form 16 PDF upload.
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-3.5">
            <p className="font-heading text-xs font-bold text-[#092645]">Can I edit prefilled values later?</p>
            <p className="mt-1 text-xs leading-relaxed">
              Yes. Every imported field can be reviewed and adjusted on the Review screen before computing your tax.
            </p>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
