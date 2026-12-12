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
import { Alert, Badge, Button, Card, Dialog, FormField, Input, PageHeader, Stepper } from '@/components/ui';
import { ITR_FILING_STEPS } from '@/lib/filing-steps';
import { CURRENT_ASSESSMENT_YEAR } from '@/lib/assessmentYear';
import { useStorageItem } from '@/lib/format';

type FlowStep = 'pan_input' | 'itd_otp' | 'prefilling';

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export default function StartFilingWorkflowPage() {
  const router = useRouter();

  const storedPan = useStorageItem('verified_pan');
  const storedName = useStorageItem('verified_name');

  const [currentStep, setCurrentStep] = useState<FlowStep>('pan_input');
  const [panInput, setPanInput] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState<string | null>(null);
  const [dob, setDob] = useState('');
  const [itdOtp, setItdOtp] = useState(['', '', '', '', '', '']);

  const panNumber = panInput ?? storedPan;
  const setPanNumber = (val: string) => setPanInput(val);
  const nameAsPerPan = nameInput ?? (storedName && storedName !== 'Taxpayer' ? storedName : '');
  const setNameAsPerPan = (val: string) => setNameInput(val);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [supportOpen, setSupportOpen] = useState(false);
  const [resendTimer, setResendTimer] = useState(150);

  const itdRefs = useRef<(HTMLInputElement | null)[]>([]);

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

    const cleanPan = panNumber.trim().toUpperCase();
    if (!PAN_REGEX.test(cleanPan)) {
      setErrorMessage('Enter a valid 10-character PAN in the format ABCDE1234F.');
      return;
    }

    if (!dob.trim()) {
      setErrorMessage('Specify your Date of Birth in DD/MM/YYYY format.');
      return;
    }

    setLoading(true);
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token');
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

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
          otp: '',
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMessage(data.detail || 'PAN verification failed. Verify your PAN and date of birth.');
        return;
      }

      localStorage.setItem('verified_pan', cleanPan);
      const displayName = data.name || nameAsPerPan || 'Taxpayer';
      localStorage.setItem('verified_name', displayName);
      if (data.simulated) {
        localStorage.setItem('is_simulated_filing', 'true');
      } else {
        localStorage.removeItem('is_simulated_filing');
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
        setErrorMessage(otpErr.detail || 'PAN saved, but ITD prefill OTP could not be requested. You can skip to Form 16 upload.');
        return;
      }

      const otpData = await otpRes.json().catch(() => ({}));
      if (otpData.simulated) {
        localStorage.setItem('is_simulated_filing', 'true');
      }

      setResendTimer(150);
      setCurrentStep('itd_otp');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Network error during PAN verification. Please retry.');
    } finally {
      setLoading(false);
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
      const token = localStorage.getItem('access_token') || localStorage.getItem('token');
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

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
        setErrorMessage(errData.detail || 'Could not verify OTP or fetch prefill data.');
        setCurrentStep('itd_otp');
        setLoading(false);
        return;
      }

      const data = await res.json();
      if (data.simulated) {
        localStorage.setItem('is_simulated_filing', 'true');
      } else {
        localStorage.removeItem('is_simulated_filing');
      }

      localStorage.setItem(
        'parsedTaxData',
        JSON.stringify({
          gross_salary: data.gross_salary || 0,
          deductions_80c: data.deductions_80c || 0,
          tds_deducted: data.tds_deducted || 0,
          employer_name: data.employer_name || '',
          capital_gains: data.capital_gains || 0,
          other_income: (data.interest_income || 0) + (data.dividend_income || 0),
          pan: panNumber.trim().toUpperCase(),
          simulated: Boolean(data.simulated),
        }),
      );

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
      localStorage.setItem('verified_pan', clean);
    }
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
        subtitle={`Step 1 of your AY ${CURRENT_ASSESSMENT_YEAR} preparation flow. Or skip straight to Form 16 PDF upload.`}
        actions={
          <Button variant="secondary" size="sm" onClick={() => setSupportOpen(true)}>
            <MessageSquare className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
            <span>Verification Help</span>
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="grid lg:grid-cols-12">
          {/* Left Navy Guidance Panel */}
          <div className="flex flex-col justify-between bg-[#092645] p-6 text-white sm:p-8 lg:col-span-5">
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

            <div className="mt-6 flex items-center justify-between border-t border-white/15 pt-4 text-xs text-slate-300">
              <span>Use OTPs only in active sessions.</span>
              <Link href="/trust" className="font-semibold text-white underline-offset-4 hover:underline">
                Security &amp; Privacy
              </Link>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-7">
            {currentStep === 'pan_input' && (
              <form onSubmit={handlePanSubmit} className="mx-auto w-full max-w-md space-y-5">
                <div>
                  <h2 className="font-heading text-xl font-bold text-[#092645] sm:text-2xl">Enter PAN details</h2>
                  <p className="mt-1 text-sm text-[#475569]">
                    Verify PAN validity or skip directly to upload your Form 16 PDFs.
                  </p>
                </div>

                {errorMessage && (
                  <Alert variant="error" title="Verification error">
                    {errorMessage}
                  </Alert>
                )}

                <FormField label="PAN Card Number" htmlFor="pan-input" hint="10-character alphanumeric ID (e.g. ABCDE1234F)" required>
                  <Input
                    id="pan-input"
                    type="text"
                    maxLength={10}
                    placeholder="ABCDE1234F"
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                    className="font-mono uppercase tracking-wider"
                    required
                  />
                </FormField>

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
                  <div className="flex items-center gap-2 sm:gap-2.5">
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
                        className="h-12 w-11 rounded-lg border border-[#E2E8F0] bg-white text-center font-mono text-lg font-bold text-[#092645] focus:border-[#092645] focus:ring-2 focus:ring-[#092645]/15 focus:outline-none sm:h-14 sm:w-12"
                      />
                    ))}
                  </div>
                  <p className="mt-2.5 text-xs text-[#64748B]">
                    {resendTimer > 0 ? (
                      <span>Resend available in {formatTimer(resendTimer)}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setResendTimer(150)}
                        className="cursor-pointer font-semibold text-[#092645] underline"
                      >
                        Reset timer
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
