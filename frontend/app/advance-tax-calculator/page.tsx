'use client';

import { useState, type FormEvent } from 'react';
import { ArrowUpRight, CalendarClock } from 'lucide-react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { Alert, Badge, Button, Card, Input, Select } from '@/components/ui';
import { estimatePublicTax } from '@/lib/tax-estimate';
import { formatINR } from '@/lib/format';

const fields = [
  { name: 'gross_salary', label: 'Gross salary' },
  { name: 'other_income', label: 'Other ordinary income' },
  { name: 'chapter_vi_a_deductions', label: 'Section 80C deduction (Old regime)' },
  { name: 'total_tax_deducted', label: 'Tax deducted or collected at source (TDS/TCS)' },
  { name: 'advance_tax_paid', label: 'Advance tax already paid' },
] as const;

const instalments = [
  { due: '15 June', share: 15 },
  { due: '15 September', share: 45 },
  { due: '15 December', share: 75 },
  { due: '15 March', share: 100 },
];

export default function AdvanceTaxCalculatorPage() {
  const [result, setResult] = useState<{ tax: number; credits: number; paid: number }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amount = (key: string) => Number(form.get(key) || 0);
    setPending(true);
    setResult(undefined);
    setError(undefined);

    try {
      const estimate = await estimatePublicTax({
        assessment_year: String(form.get('assessment_year')),
        gross_salary: amount('gross_salary'),
        other_income: amount('other_income'),
        chapter_vi_a_deductions: amount('chapter_vi_a_deductions'),
        total_tax_deducted: amount('total_tax_deducted'),
      });
      setResult({
        tax: form.get('regime') === 'old' ? estimate.old_regime.total_tax : estimate.new_regime.total_tax,
        credits: amount('total_tax_deducted'),
        paid: amount('advance_tax_paid'),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to calculate the estimate.');
    } finally {
      setPending(false);
    }
  }

  const afterCredits = result ? Math.max(0, result.tax - result.credits) : 0;
  const advanceTax = afterCredits >= 10000 ? afterCredits : 0;

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />

      <main className="flex-1">
        <section className="border-b border-[#E2E8F0] bg-[#092645] py-12 text-white sm:py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <Badge variant="orange">Quarterly Instalment Estimator</Badge>
            <h1 className="mt-3 font-heading text-3xl font-extrabold tracking-tight sm:text-5xl">
              Advance tax calculator
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Estimate annual advance tax liability and statutory quarterly instalment targets for a resident individual under 60 with salary or ordinary income.
            </p>
          </div>
        </section>

        <div className="mx-auto grid max-w-7xl items-start gap-6 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:px-8">
          <Card className="p-6 lg:col-span-6">
            <form onSubmit={calculate} className="space-y-5">
              <div className="border-b border-[#E2E8F0] pb-4">
                <h2 className="font-heading text-xl font-bold text-[#092645]">Income and withholding</h2>
                <p className="mt-1 text-xs text-[#64748B]">Advance tax applies when net tax payable after TDS/TCS is ₹10,000 or more.</p>
              </div>

              <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-sm font-semibold text-[#092645]">
                  <span>Financial year</span>
                  <Select name="assessment_year" defaultValue="2026-27">
                    <option value="2026-27">FY 2025–26 (AY 2026–27)</option>
                    <option value="2025-26">FY 2024–25 (AY 2025–26)</option>
                  </Select>
                </label>

                <label className="space-y-1.5 text-sm font-semibold text-[#092645]">
                  <span>Tax regime</span>
                  <Select name="regime">
                    <option value="new">New regime</option>
                    <option value="old">Old regime</option>
                  </Select>
                </label>

                {fields.map(({ name, label }) => (
                  <label key={name} className="space-y-1.5 text-sm font-semibold text-[#092645]">
                    <span>{label} (₹)</span>
                    <Input name={name} type="number" min="0" max="1000000000000" step="0.01" placeholder="0" />
                  </label>
                ))}
              </fieldset>

              <Button type="submit" variant="primary" loading={pending} loadingText="Estimating..." className="w-full">
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
                <span>Estimate Advance Tax</span>
              </Button>
            </form>
          </Card>

          <Card className="p-6 lg:col-span-6" aria-live="polite">
            <div className="border-b border-[#E2E8F0] pb-4">
              <h2 className="font-heading text-xl font-bold text-[#092645]">Advance tax estimate</h2>
              <p className="mt-1 text-xs text-[#64748B]">Cumulative targets due by statutory quarter dates.</p>
            </div>

            <div className="mt-5 space-y-4">
              {error && <Alert variant="error" title="Calculation error">{error}</Alert>}
              {pending && <p role="status" className="text-sm text-[#475569]">Computing advance tax instalments...</p>}
              {!result && !error && !pending && (
                <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F5F7FA] p-8 text-center">
                  <CalendarClock className="mx-auto h-7 w-7 text-[#64748B]" aria-hidden="true" />
                  <p className="mt-3 text-sm font-medium text-[#475569]">
                    Enter your income and TDS credits to calculate your quarterly instalment targets.
                  </p>
                </div>
              )}

              {result && (
                <>
                  <dl className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-4 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#475569]">Estimated tax after TDS/TCS</dt>
                      <dd className="font-semibold text-[#092645] tabular-nums">{formatINR(afterCredits)}</dd>
                    </div>
                    <div className="flex justify-between gap-4 border-t border-[#E2E8F0] pt-3 font-bold">
                      <dt className="text-[#092645]">Remaining advance tax for the year</dt>
                      <dd className="text-[#092645] tabular-nums">{formatINR(Math.max(0, advanceTax - result.paid))}</dd>
                    </div>
                  </dl>

                  {advanceTax === 0 ? (
                    <Alert variant="success" title="Below advance tax threshold">
                      Because your estimated tax after TDS/TCS is below ₹10,000, advance tax instalments are not triggered.
                    </Alert>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
                      <table className="w-full text-sm">
                        <thead className="border-b border-[#E2E8F0] bg-[#F5F7FA] text-xs font-bold uppercase tracking-wider text-[#475569]">
                          <tr>
                            <th className="px-4 py-3 text-left" scope="col">Due Date</th>
                            <th className="px-4 py-3 text-right" scope="col">Cumulative Target</th>
                            <th className="px-4 py-3 text-right" scope="col">Net Due Now</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          {instalments.map(({ due, share }) => {
                            const cumTarget = (advanceTax * share) / 100;
                            const netDue = Math.max(0, cumTarget - result.paid);
                            return (
                              <tr key={due}>
                                <th className="px-4 py-3 text-left font-medium text-[#092645]" scope="row">
                                  {due} ({share}%)
                                </th>
                                <td className="px-4 py-3 text-right font-semibold text-[#092645] tabular-nums">
                                  {formatINR(cumTarget)}
                                </td>
                                <td className="px-4 py-3 text-right font-semibold text-[#9A4A07] tabular-nums">
                                  {formatINR(netDue)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <a
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#092645] underline-offset-4 hover:underline"
                    href="https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/ITR1-FAQ"
                    target="_blank"
                    rel="noreferrer"
                  >
                    <span>Income Tax Department advance tax guidance</span>
                    <ArrowUpRight className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
                  </a>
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
