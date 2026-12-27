'use client';

import React, { useState } from 'react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { Alert, Badge, Button, Card, FormField, Input } from '@/components/ui';
import { formatINR } from '@/lib/format';

export default function NPSCalculator() {
  const [investment, setInvestment] = useState<number | ''>('');
  const [age, setAge] = useState<number | ''>('');
  const [rate, setRate] = useState<number | ''>('');

  const currentInvestment = Math.max(0, Number(investment) || 0);
  const hasValidAge = age !== '' && Number(age) >= 18 && Number(age) < 60;
  const currentAge = hasValidAge ? Number(age) : 0;
  const currentRate = Math.max(0, Math.min(30, Number(rate) || 0));

  const years = hasValidAge ? Math.max(0, 60 - currentAge) : 0;
  const months = years * 12;
  const monthlyRate = currentRate / 100 / 12;
  const futureValue =
    months === 0
      ? 0
      : monthlyRate === 0
      ? currentInvestment * months
      : currentInvestment * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate);
  const investedAmount = currentInvestment * months;
  const estimatedReturns = Math.max(0, futureValue - investedAmount);
  const lumpSum60 = futureValue * 0.6;
  const annuity40 = futureValue * 0.4;

  const handleReset = () => {
    setInvestment('');
    setAge('');
    setRate('');
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />

      <main className="flex-1">
        <section className="border-b border-[#E2E8F0] bg-[#092645] py-12 text-white sm:py-14">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <Badge variant="orange">Retirement &amp; Section 80CCD(1B)</Badge>
            <h1 className="mt-3 font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
              NPS Calculator
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Model your National Pension System corpus up to age 60 and explore exclusive Old Regime deductions under Section 80CCD(1B).
            </p>
          </div>
        </section>

        <div className="mx-auto grid max-w-5xl items-start gap-6 px-4 py-10 sm:px-6 md:grid-cols-2 lg:px-8">
          <Card className="space-y-5 p-6">
            <FormField label="Monthly Contribution (₹)" htmlFor="nps-investment">
              <Input
                id="nps-investment"
                type="number"
                min="0"
                placeholder="0"
                value={investment}
                onChange={(e) => setInvestment(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </FormField>

            <FormField label="Current Age (Years)" htmlFor="nps-age" hint="Compounded until retirement age 60 (eligible ages 18–59).">
              <Input
                id="nps-age"
                type="number"
                min="18"
                max="59"
                placeholder="30"
                value={age}
                onChange={(e) => setAge(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </FormField>

            <FormField label="Expected Return Rate (p.a. %)" htmlFor="nps-rate">
              <Input
                id="nps-rate"
                type="number"
                min="0"
                max="30"
                step="0.1"
                placeholder="10"
                value={rate}
                onChange={(e) => setRate(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </FormField>

            <Button type="button" variant="secondary" onClick={handleReset} className="w-full">
              Reset Calculator
            </Button>
          </Card>

          <div className="rounded-xl bg-[#092645] p-6 text-white shadow-sm sm:p-7">
            <h2 className="font-heading text-lg font-bold text-[#FFA654]">Projected Corpus at Age 60</h2>
            <p className="mt-1 text-xs text-slate-300">
              {age !== '' && !hasValidAge
                ? 'Enter a current age between 18 and 59 years.'
                : `Horizon: ${years} years (${months} monthly contributions)`}
            </p>

            {age !== '' && Number(age) >= 60 && (
              <div className="mt-4">
                <Alert variant="warning">At age 60 or above, regular Tier-I accumulation horizon up to 60 has completed.</Alert>
              </div>
            )}

            <dl className="mt-6 space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-3">
                <dt className="text-sm text-slate-300">Total Invested</dt>
                <dd className="font-heading text-lg font-bold tabular-nums sm:text-xl">{formatINR(investedAmount)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-3">
                <dt className="text-sm text-slate-300">Estimated Gains</dt>
                <dd className="font-heading text-lg font-bold text-[#FFA654] tabular-nums sm:text-xl">{formatINR(estimatedReturns)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-3">
                <dt className="text-sm text-slate-300">60% Tax-Free Lump Sum</dt>
                <dd className="font-heading text-base font-bold text-white tabular-nums sm:text-lg">{formatINR(lumpSum60)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-3">
                <dt className="text-sm text-slate-300">40% Mandatory Annuity</dt>
                <dd className="font-heading text-base font-bold text-slate-200 tabular-nums sm:text-lg">{formatINR(annuity40)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <dt className="text-sm font-semibold text-white">Total Pension Wealth</dt>
                <dd className="font-heading text-xl font-extrabold text-white tabular-nums sm:text-2xl">{formatINR(futureValue)}</dd>
              </div>
            </dl>

            <div className="mt-6 rounded-lg border border-white/15 bg-[#153B60] p-4 text-xs leading-relaxed text-slate-200">
              Under the Old Regime, investing ₹50,000 annually in NPS Tier-1 qualifies for an additional deduction under Section 80CCD(1B) beyond the ₹1,50,000 Section 80C limit.
            </div>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
