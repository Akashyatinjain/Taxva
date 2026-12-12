'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, TrendingUp } from 'lucide-react';
import { Alert, Badge, Card, PageHeader, ProgressBar } from '@/components/ui';
import { formatINR, useStorageItem } from '@/lib/format';

export default function OptimizerPage() {
  const storedJson = useStorageItem('parsedTaxData');
  const [apiData, setApiData] = useState<{
    gross_salary: number;
    deductions_80c: number;
    home_loan_interest: number;
    tds_deducted: number;
  } | null>(null);

  const localData = (() => {
    if (!storedJson) return { gross_salary: 0, deductions_80c: 0, home_loan_interest: 0, tds_deducted: 0 };
    try {
      const parsed = JSON.parse(storedJson);
      return {
        gross_salary: Number(parsed.gross_salary || 0),
        deductions_80c: Number(parsed.deductions_80c || 0),
        home_loan_interest: Number(parsed.home_loan_interest || 0),
        tds_deducted: Number(parsed.tds_deducted || 0),
      };
    } catch {
      return { gross_salary: 0, deductions_80c: 0, home_loan_interest: 0, tds_deducted: 0 };
    }
  })();

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) return;
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
    fetch(`${apiUrl}/api/profile`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then((profile) => {
        if (!profile || Object.keys(profile).length === 0) return;
        setApiData({
          gross_salary: Number(profile.gross_salary || 0),
          deductions_80c: Number(profile.deductions_80c || 0),
          home_loan_interest: Number(profile.home_loan_interest || 0),
          tds_deducted: Number(profile.tds_deducted || 0),
        });
      })
      .catch(() => {});
  }, []);

  const data = apiData ?? localData;

  const d80c = Math.min(150000, Math.max(0, data.deductions_80c));
  const gap80c = Math.max(0, 150000 - d80c);
  const homeLoan = Math.min(200000, Math.max(0, data.home_loan_interest));
  const pct80c = Math.round((d80c / 150000) * 100);
  const pctHomeLoan = Math.round((homeLoan / 200000) * 100);

  const deductionCards = [
    {
      section: 'Section 80C (Saved in Profile)',
      title: 'ELSS, PPF, EPF & Life Insurance',
      desc:
        gap80c > 0
          ? `You have recorded ${formatINR(d80c)} of the ₹1,50,000 Old Regime cap. Remaining headroom: ${formatINR(gap80c)}.`
          : 'You have utilized 100% of the ₹1,50,000 Section 80C limit.',
      recorded: `${formatINR(d80c)} / ₹1,50,000`,
      progress: pct80c,
      badge: gap80c === 0 ? ('success' as const) : ('orange' as const),
    },
    {
      section: 'Section 24(b) (Saved in Profile)',
      title: 'Self-Occupied Home Loan Interest',
      desc: `Recorded ${formatINR(homeLoan)} out of the ₹2,00,000 annual Old Regime housing loan interest cap.`,
      recorded: `${formatINR(homeLoan)} / ₹2,00,000`,
      progress: pctHomeLoan,
      badge: 'navy' as const,
    },
    {
      section: 'Section 80D (Reference Limit)',
      title: 'Health Insurance Premiums',
      desc: 'Old Regime allows up to ₹25,000 for self/family and up to ₹50,000 for senior citizen parents. Test exact impact in the Income Tax Calculator.',
      recorded: 'Up to ₹75,000+ eligible',
      progress: 0,
      badge: 'neutral' as const,
    },
    {
      section: 'Section 80CCD(1B) (Reference Limit)',
      title: 'National Pension System (NPS Tier-1)',
      desc: 'Old Regime provides an exclusive ₹50,000 deduction above Section 80C for NPS Tier-1 contributions.',
      recorded: 'Up to ₹50,000 eligible',
      progress: 0,
      badge: 'neutral' as const,
    },
  ];

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Tax Optimizer' }]}
        title="Tax Deduction Optimizer"
        subtitle="Check Section 80C and 24(b) utilization in your saved draft alongside Old Regime allowances."
        actions={
          <Link href="/compare" className="btn-secondary">
            <span>Compare Regimes</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        }
      />

      <div className="flex flex-col justify-between gap-6 rounded-xl bg-[#092645] p-6 text-white sm:flex-row sm:items-center sm:p-7">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#F58220] text-[#092645]">
            <TrendingUp className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#FFA654]">Old Regime Deduction Summary</p>
            <h2 className="mt-1 font-heading text-xl font-bold sm:text-2xl">
              {gap80c > 0
                ? `${formatINR(gap80c)} remaining under Section 80C cap`
                : 'Section 80C limit fully utilized'}
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              Deductions apply under the Old Regime. Compare both regimes before selecting New vs Old.
            </p>
          </div>
        </div>
        <Link href="/tax-calculator" className="btn-primary shrink-0">
          Model 80D &amp; NPS in Calculator
        </Link>
      </div>

      <Alert variant="info" title="Actuals vs reference limits">
        Section 80C and Home Loan Interest reflect values stored in your tax profile. Section 80D and 80CCD(1B) are shown for Old Regime planning and can be modeled directly in our Tax Calculator.
      </Alert>

      <div className="grid gap-5 md:grid-cols-2">
        {deductionCards.map((item) => (
          <Card key={item.section} className="flex flex-col justify-between p-6">
            <div>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <Badge variant={item.badge}>{item.section}</Badge>
                <span className="font-mono text-xs font-bold text-[#092645] tabular-nums">{item.recorded}</span>
              </div>
              <h3 className="mt-3 font-heading text-lg font-bold text-[#092645]">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">{item.desc}</p>
            </div>

            {item.progress > 0 || item.section.includes('Saved') ? (
              <div className="mt-5 pt-4 border-t border-[#E2E8F0]">
                <div className="mb-1.5 flex justify-between text-xs font-semibold text-[#475569]">
                  <span>Cap Utilization</span>
                  <span className="tabular-nums">{item.progress}%</span>
                </div>
                <ProgressBar value={item.progress} label={`${item.title} utilization`} tone="orange" />
              </div>
            ) : null}
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E8F0] pt-5">
        <Link href="/review" className="text-sm font-semibold text-[#092645] hover:underline">
          ← Back to Return Review
        </Link>
        <div className="flex flex-wrap gap-3">
          <Link href="/chat" className="btn-secondary">
            Ask AI About Deductions
          </Link>
          <Link href="/review" className="btn-primary">
            <span>Update Figures in Review</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
