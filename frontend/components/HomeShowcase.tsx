'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  Calculator,
  CheckCircle2,
  ChevronRight,
  FileSearch,
  FileText,
  Scale,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { BRAND_NAME } from '@/lib/brand';

const features = [
  {
    id: 'form16',
    label: 'Form 16 Extraction',
    shortDesc: 'Rule-based PDF parsing across up to 5 employers',
    icon: FileText,
    title: 'Multi-employer Form 16 PDF extraction',
    description:
      'Upload up to five Form 16 PDFs (max 8 MB each). TAXVA extracts employer name, PAN, gross salary, Section 80C deductions, and TDS using rule-based parsing with Gemini fallback.',
    ctaLabel: 'Upload Form 16',
    ctaHref: '/upload',
    previewTitle: 'Form 16 Parser Output (Sample Preview)',
    rows: [
      { label: 'Employer', value: 'Illustrative Corp Pvt. Ltd.', note: 'Part A TAN verified' },
      { label: 'Gross Salary (Sec 17(1))', value: '₹14,50,000', note: 'Extracted from Part B' },
      { label: 'TDS Deducted', value: '₹92,000', note: 'Matched to Part A summary' },
      { label: 'Section 80C Claimed', value: '₹1,50,000', note: 'Capped at statutory limit' },
    ],
  },
  {
    id: 'income',
    label: 'Income Analysis',
    shortDesc: 'Consolidated salary, interest & ITR-1 scope',
    icon: FileSearch,
    title: 'Consolidated salary and interest summary',
    description:
      'Combine Form 16 salary totals across employers with savings or fixed-deposit interest so your gross total income reflects your complete profile before tax computation.',
    ctaLabel: 'Open Return Review',
    ctaHref: '/review',
    previewTitle: 'Income Breakdown (Sample Preview)',
    rows: [
      { label: 'Salary Income', value: '₹14,50,000', note: 'Form 16 Part B' },
      { label: 'Interest & Other Sources', value: '₹18,500', note: 'Editable in Review' },
      { label: 'Gross Total Income', value: '₹14,68,500', note: 'Under ₹50L ITR-1 threshold' },
      { label: 'Eligible ITR Form', value: 'ITR-1 (Sahaj)', note: 'Ordinary slab income' },
    ],
  },
  {
    id: 'deductions',
    label: 'Deduction Checks',
    shortDesc: 'Sec 16(ia), 80C, 24(b) & 80CCD(1B) utilization',
    icon: Sparkles,
    title: 'Chapter VI-A & statutory deduction checks',
    description:
      'Inspect claimed Section 80C investments, Section 24(b) home loan interest, and standard deductions (₹75,000 New / ₹50,000 Old) side by side with potential Old Regime gaps.',
    ctaLabel: 'Open Tax Optimizer',
    ctaHref: '/optimizer',
    previewTitle: 'Deduction Utilization (Sample Preview)',
    rows: [
      { label: 'Standard Deduction (New)', value: '₹75,000', note: 'Sec 16(ia) AY 2026–27' },
      { label: 'Section 80C (Old)', value: '₹1,50,000', note: '100% of ₹1.5L cap utilized' },
      { label: 'Home Loan Interest (Sec 24b)', value: '₹0 / ₹2,00,000', note: 'Editable in profile' },
      { label: 'NPS Sec 80CCD(1B)', value: 'Up to ₹50,000', note: 'Modeled in Optimizer' },
    ],
  },
  {
    id: 'capital-gains',
    label: 'Capital Gains Check',
    shortDesc: 'Automatic ITR-2 scope gate for investments',
    icon: ShieldAlert,
    title: 'Automatic capital gains & ITR-2 scope gate',
    description:
      'When capital gains or losses are present in your profile, TAXVA flags ITR-1 ineligibility immediately and directs you to specialist ITR-2 options rather than omitting schedules.',
    ctaLabel: 'Explore Investments Plan',
    ctaHref: '/pricing#plan-1',
    previewTitle: 'Eligibility Guardrail (Sample Preview)',
    rows: [
      { label: 'Capital Gains Detected', value: 'Checked automatically', note: 'Profile & prefill scan' },
      { label: 'ITR-1 Eligibility', value: 'Blocked if gains != ₹0', note: 'Prevents incorrect ITR-1 export' },
      { label: 'Recommended Form', value: 'ITR-2 / Specialist', note: 'Shares, mutual funds, property' },
      { label: 'Action', value: 'Request Specialist Quote', note: 'Transparent pricing flow' },
    ],
  },
  {
    id: 'review',
    label: 'Regime Review',
    shortDesc: 'Side-by-side Sec 115BAC & 87A calculation',
    icon: Scale,
    title: 'Old vs New tax regime & marginal relief engine',
    description:
      'Calculate exact slab tax, Section 87A rebate (up to ₹12L taxable income in AY 2026–27), marginal relief, surcharge, and 4% health and education cess across both regimes.',
    ctaLabel: 'Compare Regimes',
    ctaHref: '/tax-calculator',
    previewTitle: 'Regime Comparison (AY 2026–27 Preview)',
    rows: [
      { label: 'New Regime (Sec 115BAC)', value: '₹92,586', note: 'Lower slabs + ₹75k std. deduction' },
      { label: 'Old Regime', value: '₹2,00,772', note: 'With ₹50k std. + ₹1.5L 80C' },
      { label: 'Estimated Regime Savings', value: '₹1,08,186', note: 'New Regime recommended' },
      { label: 'Net Payable after TDS', value: '₹586', note: 'TDS ₹92,000 applied' },
    ],
  },
  {
    id: 'assistant',
    label: 'Digital CA Assistant',
    shortDesc: 'Draft-aware tax guidance with PII redaction',
    icon: Bot,
    title: '24/7 AI tax assistant with draft context',
    description:
      'Ask questions about Section 115BAC slabs, HRA exemption formulas, 80C/80D caps, or your saved salary figures in the AI Tax Studio—with clear reminders to keep PAN and OTPs private.',
    ctaLabel: 'Open AI Tax Studio',
    ctaHref: '/chat',
    previewTitle: `${BRAND_NAME} AI Tax Studio (Sample Q&A)`,
    rows: [
      { label: 'Question', value: 'Which regime saves more on ₹14.5L?', note: 'Draft context attached' },
      { label: 'Rule Applied', value: 'AY 2026–27 Sec 115BAC', note: 'Updated slabs & 87A relief' },
      { label: 'Response Summary', value: 'New Regime saves ₹1,08,186', note: 'Unless 80C+80D+HRA > ₹4.75L' },
      { label: 'Privacy Rule', value: 'PAN & OTPs excluded', note: 'Guidance only, not legal advice' },
    ],
  },
] as const;

export function HomeShowcase() {
  const [activeId, setActiveId] = useState<(typeof features)[number]['id']>('form16');
  const current = features.find((f) => f.id === activeId) ?? features[0];
  const ActiveIcon = current.icon;

  return (
    <section aria-labelledby="ai-showcase-title" className="border-y border-[#E2E8F0] bg-[#F5F7FA] py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <span className="badge badge-orange">Intelligent Filing Workbench</span>
          <h2 id="ai-showcase-title" className="section-title mt-3 text-[#092645]">
            Built for accuracy from PDF upload to regime check
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#475569]">
            Inspect how TAXVA handles document parsing, statutory limits, eligibility checks, and conversational guidance inside one unified workflow.
          </p>
        </div>

        {/* Institutional 2-Pane Workbench */}
        <div className="mt-10 grid overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(9,38,69,0.04),0_12px_32px_-16px_rgba(9,38,69,0.12)] lg:grid-cols-12">
          {/* Left Rail Selector */}
          <div
            role="tablist"
            aria-label="TAXVA filing capabilities"
            className="grid grid-cols-1 divide-y divide-[#E2E8F0] border-b border-[#E2E8F0] bg-[#F5F7FA]/70 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-1 lg:border-r lg:border-b-0"
          >
            {features.map((item, idx) => {
              const Icon = item.icon;
              const selected = item.id === activeId;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveId(item.id)}
                  className={cn(
                    'relative flex cursor-pointer items-center gap-3.5 px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#092645] sm:px-5',
                    selected
                      ? 'bg-white text-[#092645] before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-[#F58220]'
                      : 'text-[#475569] hover:bg-white/70 hover:text-[#092645]',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-md border text-xs font-bold',
                      selected
                        ? 'border-[#092645] bg-[#092645] text-[#F58220]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B]',
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold text-[#64748B]">0{idx + 1}</span>
                      <span className="truncate font-heading text-sm font-bold text-[#092645]">
                        {item.label}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#64748B]">{item.shortDesc}</p>
                  </div>
                  <ChevronRight
                    className={cn('h-4 w-4 shrink-0', selected ? 'text-[#F58220]' : 'text-transparent')}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>

          {/* Right Specimen Content */}
          <div role="tabpanel" className="flex flex-col justify-between lg:col-span-8">
            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#9A4A07]">
                    <ActiveIcon className="h-3.5 w-3.5 text-[#F58220]" aria-hidden="true" />
                    <span>{current.label}</span>
                  </span>
                  <h3 className="mt-2 font-heading text-xl font-bold text-[#092645] sm:text-2xl">
                    {current.title}
                  </h3>
                  <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#475569] sm:text-base">
                    {current.description}
                  </p>
                </div>
              </div>

              {/* Navy Ledger Preview */}
              <div className="mt-6 overflow-hidden rounded-xl border border-[#153B60] bg-[#092645] bg-grid-navy p-5 text-white sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3.5">
                  <div className="flex items-center gap-2 text-xs font-bold tracking-wide sm:text-sm">
                    <Calculator className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
                    <span>{current.previewTitle}</span>
                  </div>
                  <span className="rounded border border-white/15 bg-[#153B60] px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
                    Illustrative UI Preview
                  </span>
                </div>

                <dl className="mt-3 divide-y divide-white/10">
                  {current.rows.map((row) => (
                    <div
                      key={row.label}
                      className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center"
                    >
                      <div>
                        <dt className="text-xs font-medium text-slate-300">{row.label}</dt>
                        <dd className="text-[11px] text-slate-400">{row.note}</dd>
                      </div>
                      <div className="flex items-center gap-2 font-heading text-sm font-bold text-white tabular-nums sm:text-base">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#F58220]" aria-hidden="true" />
                        <span>{row.value}</span>
                      </div>
                    </div>
                  ))}
                </dl>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E8F0] bg-[#F5F7FA] px-6 py-4 sm:px-8">
              <p className="text-xs leading-relaxed text-[#475569]">
                Sample values shown for layout clarity. Your figures update live inside your authenticated return draft.
              </p>
              <Link href={current.ctaHref} className="btn-primary shrink-0">
                <span>{current.ctaLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
