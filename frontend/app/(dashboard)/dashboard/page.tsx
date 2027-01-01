'use client';

import React, { useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  FileText,
  IndianRupee,
  Scale,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
} from 'lucide-react';
import { DashboardNameContext } from '@/lib/dashboard-profile';
import { useSelectedAssessmentYear } from '@/lib/assessmentYear';
import { clearDraftStorage, getApiBaseUrl, getAuthToken } from '@/lib/auth-client';
import { fetchFilingStatus, type FilingStatus } from '@/lib/filing-status';
import { formatINR, useStorageItem } from '@/lib/format';
import { cachedPrivateJsonFetch } from '@/lib/request-cache';
import { serviceInquiryHref } from '@/lib/marketing';
import { BRAND_NAME } from '@/lib/brand';
import { notifyWorkflowUpdated, useWorkflowState } from '@/lib/workflow';
import { Alert, Badge, Card, Dialog, PageHeader, StatCard } from '@/components/ui';
import type { TaxEstimate } from '@/lib/tax-estimate';

interface ProfileSummary {
  gross_salary?: number;
  other_income?: number;
  interest_income?: number;
  dividend_income?: number;
  deductions_80c?: number;
  tds_deducted?: number;
  tcs_paid?: number;
  advance_tax_paid?: number;
  self_assessment_tax?: number;
  capital_gains?: number;
  employer_name?: string;
  pan?: string;
  selected_regime?: string | null;
}

const filingGuideSteps = [
  {
    href: '/verify-pan',
    title: '1. Verify your PAN',
    description: 'Confirm your 10-character PAN, DOB, residential status, and provider verification status.',
  },
  {
    href: '/upload',
    title: '2. Import Form 16 & Tax PDFs',
    description: 'Upload Form 16, Form 26AS, salary slips, or capital gains statements with duplicate protection.',
  },
  {
    href: '/review',
    title: '3. Review & Confirm Return',
    description: 'Verify or edit personal details, bank accounts, income, deductions, and confirm draft totals.',
  },
  {
    href: '/compare',
    title: '4. Compare Regimes & Select',
    description: 'Evaluate Old vs New tax regime liability, rebates, and marginal relief and save your choice.',
  },
  {
    href: '/select-plan',
    title: '5. Complete Plan Checkout',
    description: 'Select your ITR filing plan and complete PayU payment verification with GST receipt.',
  },
  {
    href: '/export',
    title: '6. Validate, File & Export ITR',
    description: 'Run preflight checks, download computation PDFs / ITR JSON, or submit and e-verify.',
  },
];

export default function DashboardPage() {
  const userName = useContext(DashboardNameContext);
  const [selectedAy] = useSelectedAssessmentYear();
  const [guideOpen, setGuideOpen] = useState(false);

  const storedPan = useStorageItem('verified_pan');
  const storedTaxJson = useStorageItem('parsedTaxData');

  const { workflow, refresh: refreshWorkflow } = useWorkflowState(selectedAy);
  const [apiProfile, setApiProfile] = useState<ProfileSummary | null>(null);
  const [estimate, setEstimate] = useState<TaxEstimate | null>(null);
  const [filing, setFiling] = useState<FilingStatus | null | undefined>(undefined);

  const parsedLocalProfile: ProfileSummary | null = (() => {
    if (!storedTaxJson) return null;
    try {
      return JSON.parse(storedTaxJson) as ProfileSummary;
    } catch {
      return null;
    }
  })();

  const profile = apiProfile ?? parsedLocalProfile;
  const pan = workflow?.pan || apiProfile?.pan || storedPan || parsedLocalProfile?.pan || null;

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;

    const controller = new AbortController();
    const apiUrl = getApiBaseUrl();

    fetchFilingStatus(controller.signal, selectedAy)
      .then((status) => {
        if (!controller.signal.aborted) setFiling(status);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFiling(null);
      });

    cachedPrivateJsonFetch<ProfileSummary>(`${apiUrl}/api/profile`, token, {
      ttlMs: 12_000,
      signal: controller.signal,
    })
      .then((data: ProfileSummary | null) => {
        if (controller.signal.aborted || !data || Object.keys(data).length === 0) return;
        setApiProfile(data);

        const totalInc =
          (data.gross_salary ?? 0) +
          (data.other_income ?? 0) +
          (data.interest_income ?? 0) +
          (data.dividend_income ?? 0);
        if (totalInc > 0 && !(data.capital_gains ?? 0)) {
          fetch(`${apiUrl}/api/tax/compute`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ assessment_year: selectedAy }),
            signal: controller.signal,
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((est: TaxEstimate | null) => {
              if (!controller.signal.aborted && est) setEstimate(est);
            })
            .catch(() => {});
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [selectedAy]);

  const isVerified = filing?.status === 'verified';
  const isFiled = isVerified || filing?.status === 'submitted' || filing?.status === 'everify_pending';
  const confirmedVerification = isVerified && !filing?.simulated && !filing?.user_reported_ack;

  const filingLabel =
    filing === undefined
      ? 'Checking status…'
      : filing === null
      ? 'Status unavailable'
      : isFiled
      ? filing.simulated
        ? 'Demo filing'
        : filing.user_reported_ack
        ? 'User-reported ACK'
        : confirmedVerification
        ? 'e-Verified'
        : 'Submitted · e-Verification pending'
      : filing.status === 'submitting'
      ? 'Submission in progress'
      : filing.status === 'failed'
      ? 'Submission failed'
      : 'Draft in preparation';

  const grossIncome =
    (profile?.gross_salary ?? 0) +
    (profile?.other_income ?? 0) +
    (profile?.interest_income ?? 0) +
    (profile?.dividend_income ?? 0);
  const tdsPaid =
    (profile?.tds_deducted ?? 0) +
    (profile?.tcs_paid ?? 0) +
    (profile?.advance_tax_paid ?? 0) +
    (profile?.self_assessment_tax ?? 0);
  const hasProfileData = Boolean(profile && (grossIncome > 0 || tdsPaid > 0));

  const wfSteps = workflow?.steps ?? [];
  const nextPendingStep = wfSteps.find((s) => !s.completed || s.needs_attention) ?? wfSteps[wfSteps.length - 1];
  const step1Complete = wfSteps.find((s) => s.key === 'verify_pan')?.completed ?? Boolean(pan);
  const step2Complete = wfSteps.find((s) => s.key === 'upload')?.completed ?? hasProfileData;
  const step3Complete = wfSteps.find((s) => s.key === 'review')?.completed ?? Boolean(estimate);

  const currentStep = isFiled ? 5 : nextPendingStep ? Math.max(0, wfSteps.indexOf(nextPendingStep)) : !step1Complete ? 0 : !step2Complete ? 1 : 2;
  const nextHref = isFiled ? '/export' : nextPendingStep?.href || filingGuideSteps[currentStep]?.href || '/upload';
  const nextLabel = isFiled
    ? 'View Filing Status'
    : !step1Complete
    ? 'Start PAN Verification'
    : !step2Complete
    ? 'Upload Form 16 PDFs'
    : nextPendingStep?.key === 'review'
    ? 'Review & Confirm Return'
    : nextPendingStep?.key === 'compare'
    ? 'Compare & Select Regime'
    : nextPendingStep?.key === 'checkout'
    ? 'Complete Checkout'
    : 'Validate & Export Return';

  const activeRegimeKey = workflow?.selected_regime || estimate?.selected_regime || estimate?.recommendation.regime;
  const bestTax =
    activeRegimeKey === 'old'
      ? estimate?.old_regime.total_tax
      : activeRegimeKey === 'new'
      ? estimate?.new_regime.total_tax
      : estimate?.recommendation.best_tax;
  const refundOrPayable = bestTax !== undefined ? tdsPaid - bestTax : estimate?.recommendation.refund;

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
    refreshWorkflow();
  };

  return (
    <div className="space-y-6 pb-14">
      <PageHeader
        title={`Welcome, ${userName}`}
        subtitle={`Manage your AY ${selectedAy} income tax preparation (${workflow?.recommended_itr_form || 'ITR-1'}), document extraction, and filing status.`}
        actions={
          <>
            <Link href="/chat" className="btn-secondary">
              <Sparkles className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
              <span>Ask AI Assistant</span>
            </Link>
            <Link href={nextHref} className="btn-primary">
              <span>{nextLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </>
        }
      />

      {workflow?.computation_stale && (
        <Alert variant="warning" title="Return figures modified — regime review required">
          Your financial data changed after your last tax computation.{' '}
          <Link href="/compare" className="font-bold underline">
            Re-run Regime Comparison
          </Link>{' '}
          before exporting or filing.
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Filing Status"
          value={filingLabel}
          detail={`AY ${selectedAy}${pan ? ` · PAN ${pan}` : ' · PAN not linked'}`}
          icon={ShieldCheck}
          tone={confirmedVerification ? 'success' : isFiled ? 'warning' : 'navy'}
        />
        <StatCard
          title="Gross Income"
          value={hasProfileData ? formatINR(grossIncome) : '—'}
          detail={profile?.employer_name ? profile.employer_name : 'Upload Form 16 or verify prefill'}
          icon={IndianRupee}
          tone="navy"
        />
        <StatCard
          title="Estimated Tax"
          value={bestTax !== undefined ? formatINR(bestTax) : '—'}
          detail={
            estimate
              ? `${activeRegimeKey === 'old' ? 'Old' : 'New'} Regime${workflow?.selected_regime ? ' (Selected)' : ' (Recommended)'}`
              : profile?.capital_gains
              ? 'Capital gains require ITR-2 quote'
              : 'Review draft to compute tax'
          }
          icon={Scale}
          tone="orange"
        />
        <StatCard
          title={refundOrPayable !== undefined && refundOrPayable < 0 ? 'Balance Tax Payable' : 'Estimated Refund'}
          value={refundOrPayable !== undefined ? formatINR(Math.abs(refundOrPayable)) : '—'}
          detail={hasProfileData ? `Taxes paid: ${formatINR(tdsPaid)}` : 'TDS pending Form 16 import'}
          icon={Activity}
          tone={
            refundOrPayable === undefined
              ? 'navy'
              : refundOrPayable >= 0
              ? 'success'
              : 'warning'
          }
        />
      </div>

      {/* Main Split Workspace: Filing Progress + Action Cards */}
      <div className="grid gap-6 xl:grid-cols-12">
        {/* Left 8 Cols: Active Return Progress Card */}
        <Card accent="navy" className="flex flex-col justify-between p-5 sm:p-6 xl:col-span-8">
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Badge variant={isFiled ? 'success' : 'orange'} dot>
                AY {selectedAy} · {filingLabel}
              </Badge>
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-md px-1.5 text-xs font-semibold text-[#092645] hover:underline"
              >
                <span>View 6-step checklist</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {isFiled ? (
              <div className="space-y-4">
                <div>
                  <h2 className="font-heading text-2xl font-extrabold text-[#092645]">
                    {filing?.simulated
                      ? 'Demo return submitted'
                      : confirmedVerification
                      ? 'Your return is e-verified'
                      : 'Return submitted — complete e-verification'}
                  </h2>
                  <p className="mt-1 text-sm text-[#475569]">
                    {filing?.simulated
                      ? 'This session is using simulated demo data.'
                      : confirmedVerification
                      ? 'Your acknowledgement receipt is ready for download or printing.'
                      : 'Verify your submitted return with Aadhaar OTP within 30 days on the Export & Status page.'}
                  </p>
                </div>

                <div className="grid gap-4 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] p-4 sm:grid-cols-2">
                  <div>
                    <span className="block text-xs font-medium text-[#15803D]">ITR-V Acknowledgement Number</span>
                    <span className="mt-0.5 block font-mono text-sm font-bold text-[#092645]">
                      {filing?.acknowledgement_number || 'Unavailable'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs font-medium text-[#15803D]">Submission Date</span>
                    <span className="mt-0.5 block text-sm font-semibold text-[#092645]">
                      {filing?.date_of_filing || 'Unavailable'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <h2 className="font-heading text-2xl font-extrabold text-[#092645]">
                    Prepare your income tax return
                  </h2>
                  <p className="mt-1 text-sm text-[#475569]">
                    Complete each verified milestone below before payment checkout and export.
                  </p>
                </div>

                {/* Progress Milestones (6-Step Connected Workflow) */}
                <div className="grid gap-px overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#E2E8F0] sm:grid-cols-2 xl:grid-cols-3">
                  {(wfSteps.length > 0
                    ? wfSteps.map((s, idx) => ({
                        step: idx + 1,
                        title: s.label,
                        status: s.needs_attention
                          ? 'Needs review'
                          : s.completed
                          ? s.summary || 'Completed'
                          : s.summary || 'Pending',
                        done: s.completed && !s.needs_attention,
                        href: s.href,
                      }))
                    : [
                        {
                          step: 1,
                          title: 'PAN & Prefill',
                          status: step1Complete ? 'Saved' : 'Pending',
                          done: step1Complete,
                          href: '/verify-pan',
                        },
                        {
                          step: 2,
                          title: 'Form 16 & Income',
                          status: step2Complete ? 'Imported' : 'Pending upload',
                          done: step2Complete,
                          href: '/upload',
                        },
                        {
                          step: 3,
                          title: 'Tax Estimate & Review',
                          status: step3Complete ? 'Calculated' : 'Awaiting review',
                          done: step3Complete,
                          href: '/review',
                        },
                      ]
                  ).map((item) => (
                    <Link
                      key={item.step}
                      href={item.href}
                      className="group flex items-start gap-3 bg-white p-4 transition-colors hover:bg-[#F5F7FA]"
                    >
                      <span
                        className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-md text-xs font-bold ${
                          item.done
                            ? 'bg-[#092645] text-white'
                            : 'border border-[#E2E8F0] bg-[#F5F7FA] text-[#092645]'
                        }`}
                      >
                        {item.done ? <Check className="h-4 w-4 text-[#F58220]" aria-hidden="true" /> : item.step}
                      </span>
                      <div className="min-w-0">
                        <p className="font-heading text-sm font-bold text-[#092645] group-hover:underline">
                          {item.title}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[#64748B]">{item.status}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E8F0] pt-5">
            {isFiled ? (
              <div className="flex flex-wrap items-center gap-3">
                {confirmedVerification && (
                  <Link href="/refund" className="btn-primary">
                    <Activity className="h-4 w-4" aria-hidden="true" />
                    <span>Track Refund Status</span>
                  </Link>
                )}
                <Link href="/export" className="btn-navy">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  <span>View Receipt &amp; Status</span>
                </Link>
                <Link
                  href="/verify-pan"
                  onClick={() => void handleFileAnother()}
                  className="text-xs font-semibold text-[#092645] hover:underline"
                >
                  + File for another taxpayer
                </Link>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-3">
                  <Link href={nextHref} className="btn-primary">
                    <span>{nextLabel}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link href="/upload" className="btn-secondary">
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>Upload Form 16</span>
                  </Link>
                </div>
                <p className="text-xs text-[#64748B]">Compare Old and New regimes before checkout.</p>
              </>
            )}
          </div>
        </Card>

        {/* Right 4 Cols: Expert Assist & Guide */}
        <div className="flex flex-col gap-5 xl:col-span-4">
          <div className="rounded-xl border border-[#153B60] bg-[#092645] bg-grid-navy p-6 text-white">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#F58220] text-[#092645]">
                <User className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#FFA654]">CA Assisted</span>
                <h3 className="font-heading text-base font-bold">Need an expert to file?</h3>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              Ask about assistance with capital gains, business income, crypto, or foreign assets.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <a
                href={serviceInquiryHref('tax expert assistance')}
                className="btn-primary w-full text-center text-xs"
              >
                Ask About Availability
              </a>
              <Link
                href="/select-plan"
                className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                View Checkout Plans
              </Link>
            </div>
          </div>

          <Card className="flex flex-1 flex-col justify-between p-6">
            <div className="flex items-start gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-heading text-sm font-bold text-[#092645]">Step-by-step ITR guide</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  Jump directly to any stage of your return preparation workflow.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="mt-3 inline-flex min-h-[38px] cursor-pointer items-center gap-1 self-start text-xs font-bold text-[#092645] hover:underline"
            >
              <span>Open Filing Guide</span>
              <ChevronRight className="h-3.5 w-3.5 text-[#F58220]" aria-hidden="true" />
            </button>
          </Card>
        </div>
      </div>

      {/* Quick Access Strip */}
      <div className="grid divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(9,38,69,0.04)] md:grid-cols-2 md:divide-x md:divide-y-0">
        <Link href="/export" className="group flex items-start justify-between gap-4 p-5 transition-colors hover:bg-[#F5F7FA]">
          <div className="flex items-start gap-3.5">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] text-[#092645] group-hover:bg-[#FFF2E6]">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-heading text-base font-bold text-[#092645]">My Tax Returns &amp; Exports</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                Check acknowledgement status, download draft ITR-1 JSON, or complete Aadhaar e-verification.
              </p>
            </div>
          </div>
          <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[#64748B] group-hover:text-[#092645]" aria-hidden="true" />
        </Link>

        <Link href="/verify-pan" className="group flex items-start justify-between gap-4 p-5 transition-colors hover:bg-[#F5F7FA]">
          <div className="flex items-start gap-3.5">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] text-[#092645] group-hover:bg-[#FFF2E6]">
              <User className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-heading text-base font-bold text-[#092645]">PAN &amp; Taxpayer Profile</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                Linked PAN: <span className="font-mono font-semibold text-[#092645]">{pan || 'Not linked'}</span>. Update PAN or start prefill verification.
              </p>
            </div>
          </div>
          <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[#64748B] group-hover:text-[#092645]" aria-hidden="true" />
        </Link>
      </div>

      <Alert variant="info" title="Preparation transparency">
        {BRAND_NAME} helps you extract, verify, and compare your tax calculations. Direct e-filing depends on provider configuration; draft ITR-1 JSON downloads are available after PayU payment verification.
      </Alert>

      {/* Filing Guide Dialog */}
      <Dialog
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="ITR Filing Checklist"
        description={`Follow these six stages to prepare and finalize your AY ${selectedAy} return.`}
      >
        <ol className="space-y-2.5">
          {filingGuideSteps.map((step, index) => {
            const active = index === currentStep;
            return (
              <li key={step.href}>
                <Link
                  href={step.href}
                  onClick={() => setGuideOpen(false)}
                  className={`flex items-start justify-between gap-3 rounded-lg border p-3.5 transition-colors ${
                    active
                      ? 'border-[#F58220] bg-[#FFF2E6]'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F5F7FA]'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-heading text-sm font-bold text-[#092645]">{step.title}</span>
                      {active && <Badge variant="orange">Current Step</Badge>}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#475569]">{step.description}</p>
                  </div>
                  <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[#092645]" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ol>
      </Dialog>
    </div>
  );
}
