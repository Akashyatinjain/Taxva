'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, Scale } from 'lucide-react';
import { Alert, Badge, Card, ErrorState, PageHeader, Skeleton, Stepper } from '@/components/ui';
import { CURRENT_ASSESSMENT_YEAR } from '@/lib/assessmentYear';
import { ITR_FILING_STEPS } from '@/lib/filing-steps';
import { formatINR } from '@/lib/format';
import { useTaxEstimate } from '@/lib/tax-estimate';
import { cn } from '@/lib/utils';

export default function ComparePage() {
  const { result, error, refresh } = useTaxEstimate();
  const [selection, setSelection] = useState<'old' | 'new'>();
  const selected = selection ?? result?.recommendation.regime;

  return (
    <div className="space-y-6 pb-16">
      <Stepper steps={ITR_FILING_STEPS} activeStepIndex={3} />

      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Review', href: '/review' },
          { label: 'Compare Regimes' },
        ]}
        title={`Regime Comparison (AY ${CURRENT_ASSESSMENT_YEAR})`}
        subtitle="Compare estimated tax liability under Old and New (Sec 115BAC) rules from your saved tax profile."
        actions={
          <>
            <Link href="/review" className="btn-secondary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Review</span>
            </Link>
            <Link href="/select-plan" className="btn-primary">
              <span>Continue to Checkout</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </>
        }
      />

      {error ? (
        <ErrorState title="Could not compute comparison" message={error} onRetry={refresh} />
      ) : !result ? (
        <div role="status" className="space-y-4">
          <Skeleton className="h-16 w-full" />
          <div className="grid gap-5 md:grid-cols-2">
            <Skeleton className="h-72 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        </div>
      ) : (
        <>
          {result.warnings.length > 0 && (
            <div className="space-y-2">
              {result.warnings.map((warning) => (
                <Alert key={warning} variant="warning">
                  {warning}
                </Alert>
              ))}
            </div>
          )}

          <div className="flex flex-col justify-between gap-4 rounded-xl bg-[#092645] p-5 text-white sm:flex-row sm:items-center sm:p-6">
            <div className="flex items-start gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#F58220] text-[#092645]">
                <Scale className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#FFA654]">Estimated Regime Outcome</p>
                <p className="mt-1 font-heading text-lg font-bold sm:text-xl">
                  {result.recommendation.savings === 0
                    ? 'Both regimes produce the same estimated tax.'
                    : `The ${result.recommendation.regime === 'new' ? 'New' : 'Old'} Regime saves ${formatINR(result.recommendation.savings)}.`}
                </p>
              </div>
            </div>
            <div className="rounded-lg border border-white/15 bg-[#153B60] px-4 py-2.5 text-right shrink-0">
              <span className="block text-[11px] text-slate-300">
                {result.recommendation.refund >= 0 ? 'Estimated Refund' : 'Estimated Tax Payable'}
              </span>
              <span className="font-heading text-lg font-extrabold text-white tabular-nums">
                {formatINR(Math.abs(result.recommendation.refund))}
              </span>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {(['new', 'old'] as const).map((regime) => {
              const summary = regime === 'new' ? result.new_regime : result.old_regime;
              const isSelected = selected === regime;
              const isRecommended = result.recommendation.regime === regime;

              const rows = [
                { label: 'Gross income', value: summary.gross_income },
                { label: 'Standard deduction', value: summary.standard_deduction },
                { label: 'Other deductions included', value: summary.total_deductions - summary.standard_deduction },
                { label: 'Taxable income', value: summary.taxable_income },
                { label: 'Surcharge (after relief)', value: summary.surcharge },
                { label: 'Health & education cess (4%)', value: summary.cess },
              ];

              return (
                <Card
                  key={regime}
                  className={cn(
                    'flex flex-col justify-between p-6 transition-colors',
                    isSelected ? 'border-2 border-[#092645] shadow-md' : 'border border-[#E2E8F0]',
                  )}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelection(regime)}
                        aria-pressed={isSelected}
                        className="flex cursor-pointer items-center gap-2 text-left"
                      >
                        <h2 className="font-heading text-xl font-bold text-[#092645]">
                          {regime === 'new' ? 'New Tax Regime' : 'Old Tax Regime'}
                        </h2>
                        {isSelected && <CheckCircle2 className="h-5 w-5 text-[#F58220]" aria-hidden="true" />}
                      </button>
                      {isRecommended && <Badge variant="orange">Recommended</Badge>}
                    </div>

                    <div className="mt-4 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                        Estimated total tax
                      </p>
                      <p className="mt-1 font-heading text-3xl font-extrabold text-[#092645] tabular-nums">
                        {formatINR(summary.total_tax)}
                      </p>
                    </div>

                    <dl className="mt-5 divide-y divide-[#E2E8F0] text-sm">
                      {rows.map(({ label, value }) => (
                        <div key={label} className="flex justify-between gap-3 py-2.5">
                          <dt className="text-[#475569]">{label}</dt>
                          <dd className="font-semibold text-[#092645] tabular-nums">{formatINR(value)}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelection(regime)}
                    aria-pressed={isSelected}
                    className={cn('mt-6 w-full', isSelected ? 'btn-navy' : 'btn-secondary')}
                  >
                    {isSelected ? 'Selected for Review' : `Compare as ${regime === 'new' ? 'New' : 'Old'} Regime`}
                  </button>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
