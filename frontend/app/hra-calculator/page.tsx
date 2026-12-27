'use client';

import React, { useState } from 'react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { Alert, Badge, Button, Card, FormField, Input } from '@/components/ui';
import { formatINR } from '@/lib/format';

export default function HRACalculator() {
  const [basic, setBasic] = useState<number | ''>('');
  const [da, setDa] = useState<number | ''>('');
  const [hraReceived, setHraReceived] = useState<number | ''>('');
  const [rentPaid, setRentPaid] = useState<number | ''>('');
  const [isMetro, setIsMetro] = useState(true);

  const yearlyBasic = (Math.max(0, Number(basic) || 0) + Math.max(0, Number(da) || 0)) * 12;
  const yearlyHra = Math.max(0, Number(hraReceived) || 0) * 12;
  const yearlyRent = Math.max(0, Number(rentPaid) || 0) * 12;

  const rule1 = yearlyHra;
  const rule2 = Math.max(0, yearlyRent - 0.1 * yearlyBasic);
  const rule3 = isMetro ? 0.5 * yearlyBasic : 0.4 * yearlyBasic;

  const exemptHra = Math.min(rule1, rule2, rule3);
  const taxableHra = Math.max(0, yearlyHra - exemptHra);

  const handleReset = () => {
    setBasic('');
    setDa('');
    setHraReceived('');
    setRentPaid('');
    setIsMetro(true);
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />

      <main className="flex-1">
        <section className="border-b border-[#E2E8F0] bg-[#092645] py-12 text-white sm:py-14">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <Badge variant="orange">Section 10(13A) · Old Regime</Badge>
            <h1 className="mt-3 font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
              HRA Exemption Calculator
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Calculate your tax-exempt House Rent Allowance based on basic salary, actual HRA received, monthly rent paid, and city classification.
            </p>
          </div>
        </section>

        <div className="mx-auto grid max-w-5xl items-start gap-6 px-4 py-10 sm:px-6 md:grid-cols-2 lg:px-8">
          <Card className="space-y-5 p-6">
            <FormField label="Basic Salary (Monthly ₹)" htmlFor="hra-basic">
              <Input
                id="hra-basic"
                type="number"
                min="0"
                placeholder="0"
                value={basic}
                onChange={(e) => setBasic(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </FormField>

            <FormField label="Dearness Allowance — DA (Monthly ₹, optional)" htmlFor="hra-da">
              <Input
                id="hra-da"
                type="number"
                min="0"
                placeholder="0"
                value={da}
                onChange={(e) => setDa(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </FormField>

            <FormField label="HRA Received (Monthly ₹)" htmlFor="hra-received">
              <Input
                id="hra-received"
                type="number"
                min="0"
                placeholder="0"
                value={hraReceived}
                onChange={(e) => setHraReceived(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </FormField>

            <FormField label="Rent Paid (Monthly ₹)" htmlFor="hra-rent">
              <Input
                id="hra-rent"
                type="number"
                min="0"
                placeholder="0"
                value={rentPaid}
                onChange={(e) => setRentPaid(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </FormField>

            <label
              htmlFor="metro"
              className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-3.5 py-2.5 text-sm font-semibold text-[#092645]"
            >
              <input
                type="checkbox"
                checked={isMetro}
                onChange={(e) => setIsMetro(e.target.checked)}
                id="metro"
                className="size-4 accent-[#F58220]"
              />
              <span>Metro city resident (Delhi, Mumbai, Kolkata, Chennai — 50% limit)</span>
            </label>

            <Button type="button" variant="secondary" onClick={handleReset} className="w-full">
              Reset Calculator
            </Button>

            <Alert variant="info">
              Section 10(13A) HRA exemption is available only under the Old Tax Regime.
            </Alert>
          </Card>

          <div className="rounded-xl bg-[#092645] p-6 text-white shadow-sm sm:p-7">
            <h2 className="font-heading text-lg font-bold text-[#FFA654]">Annual HRA Breakdown</h2>
            <p className="mt-1 text-xs text-slate-300">Exemption equals the lowest of the three Section 10(13A) limits.</p>

            <dl className="mt-6 space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-3">
                <dt className="text-sm text-slate-300">Total HRA Received</dt>
                <dd className="font-heading text-lg font-bold tabular-nums sm:text-xl">{formatINR(yearlyHra)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-3">
                <dt className="text-sm text-slate-300">Exempted HRA (Tax Free)</dt>
                <dd className="font-heading text-lg font-bold text-[#FFA654] tabular-nums sm:text-xl">{formatINR(exemptHra)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <dt className="text-sm font-semibold text-white">Taxable HRA</dt>
                <dd className="font-heading text-xl font-extrabold text-white tabular-nums sm:text-2xl">{formatINR(taxableHra)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
