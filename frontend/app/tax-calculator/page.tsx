'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, Calculator } from 'lucide-react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { Alert, Badge, Button, Card, Input, Select } from '@/components/ui';
import { estimatePublicTax, type TaxEstimate } from '@/lib/tax-estimate';
import { formatINR } from '@/lib/format';

const inputs = [
  { name: 'gross_salary', label: 'Gross salary' },
  { name: 'salary_exemptions', label: 'Eligible salary exemptions', hint: 'Old regime only (HRA, LTA, etc.)' },
  { name: 'interest_income', label: 'Interest income' },
  { name: 'other_income', label: 'Other income at slab rates' },
  { name: 'chapter_vi_a_deductions', label: 'Section 80C deduction' },
  { name: 'home_loan_interest', label: 'Home loan interest (Sec 24b)' },
  { name: 'nps_deduction', label: 'NPS deduction (80CCD(1B))' },
  { name: 'medical_deduction', label: 'Health insurance (80D)' },
  { name: 'interest_deduction', label: 'Interest deduction (80TTA/80TTB)' },
] as const;

const rows = [
  { label: 'Gross income', field: 'gross_income' },
  { label: 'Standard deduction', field: 'standard_deduction' },
  { label: 'Deductions & exemptions (total)', field: 'total_deductions' },
  { label: 'Taxable income', field: 'taxable_income' },
  { label: 'Slab tax (before rebate)', field: 'slab_tax' },
  { label: 'Section 87A rebate', field: 'rebate_87a' },
  { label: 'Marginal relief', field: 'marginal_relief' },
  { label: 'Surcharge (after marginal relief)', field: 'surcharge' },
  { label: 'Health & education cess (4%)', field: 'cess' },
  { label: 'Total estimated tax', field: 'total_tax' },
] as const;

export default function TaxCalculatorPage() {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<TaxEstimate>();
  const [error, setError] = useState<string>();

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amounts = Object.fromEntries(inputs.map(({ name }) => [name, Number(form.get(name) || 0)]));
    setPending(true);
    setError(undefined);
    setResult(undefined);

    try {
      setResult(
        await estimatePublicTax({
          ...amounts,
          assessment_year: String(form.get('assessment_year')),
          age_group: String(form.get('age_group')),
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to calculate your estimate.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />

      <main className="flex-1">
        <section className="border-b border-[#E2E8F0] bg-[#092645] py-12 text-white sm:py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <Badge variant="orange">Statutory Tax Engine</Badge>
            <h1 className="mt-3 font-heading text-3xl font-extrabold tracking-tight sm:text-5xl">
              Income tax calculator
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Compare the Old and New tax regimes for a resident individual with salary, interest, or ordinary slab-rate income. Leave out capital gains and special surcharge-capped income such as dividends.
            </p>
          </div>
        </section>

        <div className="mx-auto grid max-w-7xl items-start gap-6 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:px-8">
          <Card className="p-6 lg:col-span-6">
            <form onSubmit={calculate} className="space-y-5">
              <div className="border-b border-[#E2E8F0] pb-4">
                <h2 className="font-heading text-xl font-bold text-[#092645]">Income and deductions</h2>
                <p className="mt-1 text-xs text-[#64748B]">All figures in Indian Rupees (₹) for the full financial year.</p>
              </div>

              <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-sm font-semibold text-[#092645]">
                  <span>Financial / Assessment year</span>
                  <Select name="assessment_year" defaultValue="2026-27">
                    <option value="2026-27">FY 2025–26 (AY 2026–27)</option>
                    <option value="2025-26">FY 2024–25 (AY 2025–26)</option>
                  </Select>
                </label>

                <label className="space-y-1.5 text-sm font-semibold text-[#092645]">
                  <span>Age group</span>
                  <Select name="age_group">
                    <option value="below60">Under 60</option>
                    <option value="senior">60 to 79 (Senior)</option>
                    <option value="super">80 or older (Super Senior)</option>
                  </Select>
                </label>

                {inputs.map((input) => (
                  <label key={input.name} className="space-y-1.5 text-sm font-semibold text-[#092645]">
                    <span>{input.label} (₹)</span>
                    <Input
                      name={input.name}
                      type="number"
                      min="0"
                      max="1000000000000"
                      step="0.01"
                      placeholder="0"
                    />
                    {'hint' in input && <span className="block text-xs font-normal text-[#64748B]">{input.hint}</span>}
                  </label>
                ))}
              </fieldset>

              <Button type="submit" variant="primary" loading={pending} loadingText="Calculating..." className="w-full">
                <Calculator className="h-4 w-4" aria-hidden="true" />
                <span>Calculate Tax Estimate</span>
              </Button>
            </form>
          </Card>

          <Card className="p-6 lg:col-span-6" aria-live="polite">
            <div className="border-b border-[#E2E8F0] pb-4">
              <h2 className="font-heading text-xl font-bold text-[#092645]">Regime comparison</h2>
              <p className="mt-1 text-xs text-[#64748B]">Computed using our backend statutory tax rules.</p>
            </div>

            <div className="mt-5 space-y-4">
              {error && <Alert variant="error" title="Calculation unavailable">{error}</Alert>}
              {pending && <p role="status" className="text-sm font-medium text-[#475569]">Computing Old and New regime slabs...</p>}
              {!result && !error && !pending && (
                <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F5F7FA] p-8 text-center">
                  <Calculator className="mx-auto h-7 w-7 text-[#64748B]" aria-hidden="true" />
                  <p className="mt-3 text-sm font-medium text-[#475569]">
                    Enter your salary and deduction figures to view a full side-by-side comparison.
                  </p>
                </div>
              )}

              {result && (
                <>
                  <Alert variant="info" title="Regime summary">
                    {result.recommendation.savings === 0
                      ? 'Both regimes yield the same estimated tax liability.'
                      : `${result.recommendation.regime === 'new' ? 'New Regime' : 'Old Regime'} is lower by ${formatINR(result.recommendation.savings)}.`}
                  </Alert>

                  <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
                    <table className="w-full text-sm">
                      <thead className="border-b border-[#E2E8F0] bg-[#F5F7FA] text-xs font-bold uppercase tracking-wider text-[#475569]">
                        <tr>
                          <th className="px-4 py-3 text-left" scope="col">Component</th>
                          <th className="px-4 py-3 text-right" scope="col">Old Regime</th>
                          <th className="px-4 py-3 text-right" scope="col">New Regime</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {rows.map(({ label, field }, idx) => (
                          <tr key={field} className={idx === rows.length - 1 ? 'bg-[#FFF2E6]/60 font-bold' : ''}>
                            <th className="px-4 py-3 text-left font-medium text-[#092645]" scope="row">
                              {label}
                            </th>
                            <td className="px-4 py-3 text-right font-semibold text-[#092645] tabular-nums">
                              {formatINR(result.old_regime[field] ?? 0)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-[#092645] tabular-nums">
                              {formatINR(result.new_regime[field] ?? 0)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {result.warnings.map((warning) => (
                    <Alert key={warning} variant="warning">{warning}</Alert>
                  ))}

                  <div className="pt-2">
                    <Link href="/upload" className="btn-navy w-full sm:w-auto">
                      <span>Start ITR Preparation</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </>
              )}
            </div>
          </Card>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
