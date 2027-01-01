'use client';

import React, { useState } from 'react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { PublicPageHero } from '@/components/PublicPageHero';
import { Button, Card, FormField, Input } from '@/components/ui';
import { formatINR } from '@/lib/format';

export default function SIPCalculator() {
  const [investment, setInvestment] = useState<number | ''>('');
  const [rate, setRate] = useState<number | ''>('');
  const [years, setYears] = useState<number | ''>('');

  const currentInvestment = Math.max(0, Number(investment) || 0);
  const currentRate = Math.max(0, Math.min(50, Number(rate) || 0));
  const currentYears = Math.max(0, Math.min(60, Number(years) || 0));

  const months = currentYears * 12;
  const monthlyRate = currentRate / 100 / 12;
  const futureValue =
    months === 0
      ? 0
      : monthlyRate === 0
      ? currentInvestment * months
      : currentInvestment * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate);
  const investedAmount = currentInvestment * months;
  const estReturns = Math.max(0, futureValue - investedAmount);

  const handleReset = () => {
    setInvestment('');
    setRate('');
    setYears('');
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />

      <main className="flex-1">
        <PublicPageHero
          badge="Wealth & Mutual Fund Planner"
          title="SIP Calculator"
          description="Model systematic monthly investments, estimated compounding returns, and total projected maturity value."
          breadcrumbLabel="SIP Calculator"
          maxWidthClass="max-w-5xl"
        />

        <div className="mx-auto grid max-w-5xl items-start gap-6 px-4 py-10 sm:px-6 md:grid-cols-2 lg:px-8">
          <Card accent="navy" className="space-y-5 p-6">
            <FormField label="Monthly Investment (₹)" htmlFor="sip-investment">
              <Input
                id="sip-investment"
                type="number"
                min="0"
                placeholder="0"
                value={investment}
                onChange={(e) => setInvestment(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </FormField>

            <FormField label="Expected Return Rate (p.a. %)" htmlFor="sip-rate">
              <Input
                id="sip-rate"
                type="number"
                min="0"
                max="50"
                step="0.1"
                placeholder="12"
                value={rate}
                onChange={(e) => setRate(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </FormField>

            <FormField label="Investment Horizon (Years)" htmlFor="sip-years">
              <Input
                id="sip-years"
                type="number"
                min="0"
                max="60"
                placeholder="10"
                value={years}
                onChange={(e) => setYears(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </FormField>

            <Button type="button" variant="secondary" onClick={handleReset} className="w-full">
              Reset Calculator
            </Button>
          </Card>

          <div className="overflow-hidden rounded-xl border border-[#153B60] bg-[#092645] bg-grid-navy p-6 text-white shadow-sm sm:p-7">
            <h2 className="font-heading text-lg font-bold text-[#FFA654]">Projected SIP Value</h2>
            <p className="mt-1 text-xs text-slate-300">Illustrative monthly compounding calculation</p>

            <dl className="mt-6 space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-3">
                <dt className="text-sm text-slate-300">Invested Amount</dt>
                <dd className="font-heading text-lg font-bold tabular-nums sm:text-xl">{formatINR(investedAmount)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-3">
                <dt className="text-sm text-slate-300">Estimated Returns</dt>
                <dd className="font-heading text-lg font-bold text-[#FFA654] tabular-nums sm:text-xl">{formatINR(estReturns)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <dt className="text-sm font-semibold text-white">Total Value</dt>
                <dd className="font-heading text-xl font-extrabold text-white tabular-nums sm:text-2xl">{formatINR(futureValue)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
