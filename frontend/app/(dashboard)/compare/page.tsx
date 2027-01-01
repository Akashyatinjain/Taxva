'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, Info, Scale } from 'lucide-react';
import { Alert, Badge, Button, Card, ErrorState, PageHeader, Skeleton, Stepper } from '@/components/ui';
import { formatAssessmentYearLabel, useSelectedAssessmentYear } from '@/lib/assessmentYear';
import { extractApiError, getApiBaseUrl, getAuthToken } from '@/lib/auth-client';
import { ITR_FILING_STEPS } from '@/lib/filing-steps';
import { formatINR } from '@/lib/format';
import { useTaxEstimate } from '@/lib/tax-estimate';
import { notifyWorkflowUpdated, useWorkflowState } from '@/lib/workflow';
import { cn } from '@/lib/utils';

export default function ComparePage() {
  const [selectedAy] = useSelectedAssessmentYear();
  const { result, error, isLoading, refresh } = useTaxEstimate(selectedAy);
  const { workflow, refresh: refreshWorkflow } = useWorkflowState(selectedAy);

  const [selectionOverride, setSelectionOverride] = useState<'old' | 'new' | null>(null);
  const [savingRegime, setSavingRegime] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string>('');
  const [saveError, setSaveError] = useState<string>('');

  const selected: 'old' | 'new' | undefined =
    selectionOverride ??
    (result?.selected_regime === 'old' || result?.selected_regime === 'new'
      ? result.selected_regime
      : workflow?.selected_regime ?? result?.recommendation.regime);

  const activeSummary = result ? (selected === 'old' ? result.old_regime : result.new_regime) : undefined;
  const activeRefundOrPayable =
    activeSummary?.refund_or_payable ??
    (selected === result?.recommendation.regime ? result?.recommendation.refund : undefined);

  const handleSelectRegime = async (regime: 'old' | 'new') => {
    setSelectionOverride(regime);
    setSavingRegime(true);
    setSaveMessage('');
    setSaveError('');
    try {
      const token = getAuthToken();
      if (!token) throw new Error('Sign in to save your tax regime selection.');
      const res = await fetch(`${getApiBaseUrl()}/api/tax/select-regime`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          assessment_year: selectedAy,
          regime,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractApiError(data, res.status, 'Could not save selected tax regime.'));
      }
      setSaveMessage(
        `${regime === 'new' ? 'New' : 'Old'} Tax Regime saved to your AY ${selectedAy} return draft.`,
      );
      notifyWorkflowUpdated();
      refreshWorkflow();
      refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save tax regime.');
    } finally {
      setSavingRegime(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <Stepper steps={ITR_FILING_STEPS} activeStepIndex={3} />

      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Review', href: '/review' },
          { label: 'Compare Regimes' },
        ]}
        title={`Regime Comparison · ${formatAssessmentYearLabel(selectedAy)}`}
        subtitle="Compare Old and New (Sec 115BAC) slabs, rebates, and marginal relief, then confirm your chosen regime."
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

      {saveMessage && <Alert variant="success">{saveMessage}</Alert>}
      {saveError && <Alert variant="error">{saveError}</Alert>}
      {workflow?.computation_stale && (
        <Alert variant="warning" title="Refreshing tax calculation">
          Your financial details changed recently — confirming a regime below stores the refreshed computation.
        </Alert>
      )}

      {error ? (
        <ErrorState title="Could not compute comparison" message={error} onRetry={refresh} />
      ) : isLoading || !result ? (
        <div role="status" className="space-y-4">
          <Skeleton className="h-16 w-full" />
          <div className="grid gap-5 md:grid-cols-2">
            <Skeleton className="h-72 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        </div>
      ) : (
        <>
          {(result.warnings ?? []).length > 0 && (
            <div className="space-y-2">
              {(result.warnings ?? []).map((warning) => (
                <Alert key={warning} variant="warning">
                  {warning}
                </Alert>
              ))}
            </div>
          )}

          <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#153B60] bg-[#092645] bg-grid-navy p-5 text-white sm:flex-row sm:items-center sm:p-6">
            <div className="flex items-start gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#F58220] text-[#092645]">
                <Scale className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#FFA654]">
                  {workflow?.selected_regime
                    ? `Active Regime Selected: ${workflow.selected_regime.toUpperCase()}`
                    : 'Recommended Tax Outcome'}
                </p>
                <p className="mt-1 font-heading text-lg font-bold sm:text-xl">
                  {result.recommendation.savings === 0
                    ? 'Both regimes produce the same estimated tax liability.'
                    : `The ${result.recommendation.regime === 'new' ? 'New' : 'Old'} Regime saves ${formatINR(result.recommendation.savings)}.`}
                </p>
                {result.explanation?.reason && (
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    {result.explanation.reason}
                  </p>
                )}
              </div>
            </div>
            <div className="shrink-0 rounded-lg border border-white/15 bg-[#153B60] px-4 py-2.5 text-right">
              <span className="block text-[11px] text-slate-300">
                {(activeRefundOrPayable ?? 0) >= 0
                  ? `Estimated Refund (${selected === 'old' ? 'Old' : 'New'})`
                  : `Balance Tax Payable (${selected === 'old' ? 'Old' : 'New'})`}
              </span>
              <span className="font-heading text-lg font-extrabold text-white tabular-nums">
                {formatINR(Math.abs(activeRefundOrPayable ?? 0))}
              </span>
            </div>
          </div>

          {result.explanation?.unavailable_in_new && result.explanation.unavailable_in_new.length > 0 && (
            <Alert variant="info" title="Deductions omitted in New Regime (Sec 115BAC)">
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#092645]" aria-hidden="true" />
                <span>
                  Under the New Regime, these Old Regime claims do not reduce taxable income:{' '}
                  <strong>{result.explanation.unavailable_in_new.join(', ')}</strong>.
                </span>
              </div>
            </Alert>
          )}

          <div className="grid gap-6 md:grid-cols-2">
            {(['new', 'old'] as const).map((regime) => {
              const summary = regime === 'new' ? result.new_regime : result.old_regime;
              const isSelected = selected === regime;
              const isRecommended = result.recommendation.regime === regime;
              const isPersisted = workflow?.selected_regime === regime;

              const otherDeductions = Math.max(
                0,
                summary.total_deductions - summary.standard_deduction,
              );
              const rows = [
                { label: 'Gross total income', value: summary.gross_income },
                { label: 'Standard deduction u/s 16(ia)', value: summary.standard_deduction },
                {
                  label: regime === 'new' ? 'Employer NPS u/s 80CCD(2)' : 'Exemptions & Chapter VI-A deductions',
                  value: otherDeductions,
                },
                { label: 'Taxable income', value: summary.taxable_income },
                { label: 'Taxable income (rounded u/s 288A)', value: summary.rounded_taxable_income ?? summary.taxable_income },
                { label: 'Income tax on slabs', value: summary.slab_tax ?? summary.total_tax },
                { label: 'Less: Rebate u/s 87A', value: -(summary.rebate_87a ?? 0) },
                { label: 'Less: Marginal relief', value: -(summary.marginal_relief ?? 0) },
                { label: 'Surcharge (after relief)', value: summary.surcharge },
                { label: 'Health & education cess (4%)', value: summary.cess },
                { label: 'Taxes already paid (TDS/Advance)', value: -(summary.taxes_paid ?? 0) },
              ];

              const netOutcome = summary.refund_or_payable ?? 0;

              return (
                <Card
                  key={regime}
                  accent={isSelected ? 'orange' : 'none'}
                  className={cn(
                    'flex min-w-0 flex-col justify-between p-5 transition-all sm:p-6',
                    isSelected
                      ? 'border-[#092645] shadow-[0_8px_24px_-12px_rgba(9,38,69,0.2)]'
                      : 'border-[#E2E8F0]',
                  )}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSelectRegime(regime)}
                        aria-pressed={isSelected}
                        className="flex cursor-pointer items-center gap-2 text-left"
                      >
                        <h2 className="font-heading text-xl font-bold text-[#092645]">
                          {regime === 'new' ? 'New Tax Regime' : 'Old Tax Regime'}
                        </h2>
                        {isSelected && <CheckCircle2 className="h-5 w-5 text-[#F58220]" aria-hidden="true" />}
                      </button>
                      <div className="flex flex-wrap gap-1.5">
                        {isRecommended && <Badge variant="orange">Recommended</Badge>}
                        {isPersisted && <Badge variant="success">Saved Choice</Badge>}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                          Total tax liability
                        </p>
                        <p className="mt-1 font-heading text-3xl font-extrabold text-[#092645] tabular-nums">
                          {formatINR(summary.total_tax)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] font-semibold uppercase text-[#64748B]">
                          {netOutcome >= 0 ? 'Est. Refund' : 'Net Payable'}
                        </p>
                        <p
                          className={cn(
                            'mt-1 font-heading text-lg font-extrabold tabular-nums',
                            netOutcome >= 0 ? 'text-[#15803D]' : 'text-[#B45309]',
                          )}
                        >
                          {formatINR(Math.abs(netOutcome))}
                        </p>
                      </div>
                    </div>

                    <dl className="mt-5 divide-y divide-[#E2E8F0] text-xs sm:text-sm">
                      {rows.map(({ label, value }) => (
                        <div key={label} className="flex justify-between gap-3 py-2">
                          <dt className="text-[#475569]">{label}</dt>
                          <dd
                            className={cn(
                              'font-semibold tabular-nums',
                              value < 0 ? 'text-[#15803D]' : 'text-[#092645]',
                            )}
                          >
                            {value < 0 ? `−${formatINR(Math.abs(value))}` : formatINR(value)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>

                  <Button
                    type="button"
                    variant={isSelected ? 'navy' : 'secondary'}
                    loading={savingRegime && selectionOverride === regime}
                    onClick={() => void handleSelectRegime(regime)}
                    aria-pressed={isSelected}
                    className="mt-6 w-full"
                  >
                    {isPersisted
                      ? `Confirmed: ${regime === 'new' ? 'New' : 'Old'} Regime`
                      : `Select & Save ${regime === 'new' ? 'New' : 'Old'} Regime`}
                  </Button>
                </Card>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-5 py-3 text-xs text-[#64748B]">
            <span>
              Statutory rule baseline:{' '}
              <strong className="text-[#092645]">
                {result.rule_source || 'Income Tax Act (Finance Act Verified Rules)'}
              </strong>
              {result.effective_date ? ` · Effective ${result.effective_date}` : ''}
            </span>
            <Link href="/optimizer" className="font-semibold text-[#092645] hover:underline">
              Test extra tax-saving investments in Optimizer →
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
