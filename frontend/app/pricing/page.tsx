'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BriefcaseBusiness, Check, FileText, TrendingUp } from 'lucide-react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { PublicPageHero } from '@/components/PublicPageHero';
import { Badge, Card } from '@/components/ui';
import { serviceInquiryHref } from '@/lib/marketing';
import { formatPrice, usePaymentPlans } from '@/lib/payu';

const incomeOptions = [
  { label: 'Salary or Form 16', tier: 0 },
  { label: 'Domestic shares or mutual funds', tier: 1 },
  { label: 'Business, freelance, or F&O income', tier: 2 },
  { label: 'Crypto or foreign income', tier: 2 },
];

export default function PricingPage() {
  const { plans: livePlans } = usePaymentPlans();
  const [selected, setSelected] = useState<string[]>([]);

  const salariedTotal = livePlans?.salaried.total ?? 497;
  const planningTotal = livePlans?.salaried_with_planning.total ?? 1086;
  const expertTotal = livePlans?.expert.total ?? 4718;
  const callTotal = livePlans?.guidance_call.total ?? 236;

  const plans = [
    {
      name: 'Salary (ITR-1)',
      icon: FileText,
      coverage: 'Salary, Form 16 & interest income up to ₹50L',
      description:
        'Upload Form 16 PDFs from up to five employers, review extracted salary and TDS figures, and compare Old vs New regimes.',
      price: formatPrice(salariedTotal),
      pricingNote: `Includes 18% GST. Add tax planning for ${formatPrice(planningTotal)} total. Start preparation free.`,
      features: [
        'Multi-employer Form 16 extraction',
        'Section 87A & marginal relief check',
        'PayU checkout before filing/export',
      ],
      href: '/upload',
      action: 'Start Preparation',
      external: false,
      highlighted: true,
    },
    {
      name: 'Investments (ITR-2)',
      icon: TrendingUp,
      coverage: 'Domestic shares, mutual funds & capital gains',
      description:
        'Request a quote to review broker statements, compute short-term and long-term capital gains, and prepare ITR-2.',
      price: 'Request Quote',
      pricingNote: 'Pricing depends on the number of statements and transactions that require review.',
      features: [
        'Automatic capital gains detection in review',
        'STCG & LTCG statement scoping',
        'Dedicated quote before commitment',
      ],
      href: serviceInquiryHref('the Investments plan'),
      action: 'Ask About Investment Filing',
      external: true,
      highlighted: false,
    },
    {
      name: 'Specialist (ITR-3/4)',
      icon: BriefcaseBusiness,
      coverage: 'Business, freelance, F&O, crypto, or foreign income',
      description:
        'Discuss your income sources and receive tailored support for presumptive taxation, trading books, VDA, or NRI disclosures.',
      price: 'Request Quote',
      pricingNote: 'Pricing depends on the scope of specialist compliance and CA review.',
      features: [
        'Business & freelance return scoping',
        'Crypto / VDA & foreign asset enquiries',
        'CA review availability check',
      ],
      href: serviceInquiryHref('the Specialist plan'),
      action: 'Ask About Specialist Filing',
      external: true,
      highlighted: false,
    },
  ];

  const recommendedTier = incomeOptions.reduce(
    (tier, option) => (selected.includes(option.label) ? Math.max(tier, option.tier) : tier),
    -1,
  );
  const recommended = plans[recommendedTier];

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />

      <main className="flex-1">
        <PublicPageHero
          badge="Filing Plans & Pricing"
          title="Clear pricing aligned with your income sources"
          description="Begin Form 16 preparation free. Salaried ITR-1 checkout is priced transparently with GST, while investment and specialist filings are scoped upfront."
          breadcrumbLabel="Pricing"
          tone="light"
          maxWidthClass="max-w-6xl"
        />

        <div className="mx-auto max-w-6xl space-y-10 px-4 py-12 sm:px-6 lg:px-8">
          {/* Interactive Plan Finder */}
          <section
            aria-labelledby="plan-finder"
            className="grid gap-6 rounded-xl border border-[#153B60] bg-[#092645] bg-grid-navy p-6 text-white sm:p-8 lg:grid-cols-12"
          >
            <fieldset className="lg:col-span-7">
              <legend id="plan-finder" className="font-heading text-xl font-bold">
                Find your recommended plan
              </legend>
              <p className="mt-1 text-sm text-slate-300">Select all income sources that apply to your assessment year.</p>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {incomeOptions.map(({ label }) => {
                  const checked = selected.includes(label);
                  return (
                    <label
                      key={label}
                      className={`flex min-h-[46px] cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${
                        checked
                          ? 'border-[#F58220] bg-[#153B60] text-white'
                          : 'border-white/20 bg-white/5 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 accent-[#F58220]"
                        checked={checked}
                        onChange={(event) => {
                          const isChecked = event.target.checked;
                          setSelected((prev) =>
                            isChecked ? [...prev, label] : prev.filter((item) => item !== label),
                          );
                        }}
                      />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="flex min-h-32 flex-col justify-center rounded-xl border border-white/15 bg-[#153B60]/80 p-5 lg:col-span-5">
              <div aria-live="polite" aria-atomic="true">
                {recommended ? (
                  <>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#FFA654]">Suggested Plan</p>
                    <p className="mt-1.5 font-heading text-xl font-bold text-white">{recommended.name}</p>
                    <p className="mt-1 text-sm text-slate-200">{recommended.pricingNote}</p>
                  </>
                ) : (
                  <p className="text-sm text-slate-200">
                    Select one or more income types to highlight the plan suited to your return.
                  </p>
                )}
              </div>
              {recommended && (
                <a
                  className="mt-4 inline-flex items-center gap-1.5 self-start text-sm font-bold text-[#FFA654] underline-offset-4 hover:underline"
                  href={`#plan-${recommendedTier}`}
                >
                  <span>Jump to {recommended.name}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </section>

          {/* Plan Cards with Header Crowns */}
          <section className="grid gap-6 md:grid-cols-2 lg:grid-cols-3" aria-label="Compare filing plans">
            {plans.map(({ name, icon: Icon, coverage, description, price, pricingNote, features, href, action, external, highlighted }, index) => (
              <article
                key={name}
                id={`plan-${index}`}
                className={`flex scroll-mt-24 flex-col overflow-hidden rounded-xl bg-white transition-all target:ring-2 target:ring-[#F58220] ${
                  highlighted
                    ? 'border border-[#092645] shadow-[0_8px_28px_-12px_rgba(9,38,69,0.22)]'
                    : 'border border-[#E2E8F0] shadow-[0_1px_2px_rgba(9,38,69,0.04)]'
                }`}
              >
                <div
                  className={
                    highlighted
                      ? 'border-b border-[#153B60] bg-[#092645] p-6 text-white'
                      : 'border-b border-[#E2E8F0] bg-[#F5F7FA] p-6'
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2">
                      <Icon className={`h-4 w-4 ${highlighted ? 'text-[#F58220]' : 'text-[#153B60]'}`} aria-hidden="true" />
                      <h2 className={`font-heading text-lg font-bold ${highlighted ? 'text-white' : 'text-[#092645]'}`}>
                        {name}
                      </h2>
                    </span>
                    {highlighted && <Badge variant="orange">Standard ITR-1</Badge>}
                  </div>
                  <p
                    className={`mt-4 font-heading text-2xl font-extrabold tracking-tight tabular-nums ${
                      highlighted ? 'text-white' : 'text-[#092645]'
                    }`}
                  >
                    {price}
                  </p>
                  <p className={`mt-1 text-xs font-medium ${highlighted ? 'text-slate-300' : 'text-[#153B60]'}`}>
                    {coverage}
                  </p>
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <p className="text-sm leading-relaxed text-[#475569]">{description}</p>
                  <ul className="mt-5 space-y-2.5 border-t border-[#E2E8F0] pt-5 text-xs text-[#475569] sm:text-sm">
                    {features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F58220]" aria-hidden="true" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto pt-6">
                    <p className="mb-4 text-xs leading-relaxed text-[#64748B]">{pricingNote}</p>
                    {external ? (
                      <a href={href} className="btn-secondary w-full">
                        <span>{action}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </a>
                    ) : (
                      <Link href={href} className={highlighted ? 'btn-primary w-full' : 'btn-navy w-full'}>
                        <span>{action}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </section>

          {/* Optional Add-ons Strip */}
          <Card subtle className="p-6">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div>
                <h2 className="font-heading text-lg font-bold text-[#092645]">
                  Need live guidance or CA-assisted filing?
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  During return review you can book a 30-minute live guidance call ({formatPrice(callTotal)} incl. GST) or full Expert Filing assistance ({formatPrice(expertTotal)} incl. GST).
                </p>
              </div>
              <Link href="/select-plan" className="btn-navy shrink-0">
                Go to Checkout
              </Link>
            </div>
          </Card>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
