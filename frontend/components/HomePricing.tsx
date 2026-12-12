'use client';

import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { formatPrice, usePaymentPlans } from '@/lib/payu';
import { serviceInquiryHref } from '@/lib/marketing';

export function HomePricing() {
  const { plans } = usePaymentPlans();

  const salariedTotal = plans?.salaried.total ?? 497;
  const salariedBase = plans?.salaried.base ?? 1057;
  const salariedDiscount = plans?.salaried.discount ?? 636;
  const salariedGst = plans?.salaried.gst ?? 76;
  const planningTotal = plans?.salaried_with_planning.total ?? 1086;
  const expertTotal = plans?.expert.total ?? 4718;

  const tiers = [
    {
      name: 'Salaried (ITR-1)',
      badge: 'Self-Filing',
      price: formatPrice(salariedTotal),
      subtext: `Base ${formatPrice(salariedBase)} − ${formatPrice(salariedDiscount)} discount + ${formatPrice(salariedGst)} GST`,
      description: 'For resident individuals with salary (Form 16) and interest income up to ₹50 lakh.',
      features: [
        'Start preparation & Form 16 parsing free',
        'Multi-employer Form 16 aggregation (up to 5 PDFs)',
        'Old vs New regime computation (AY 2026–27 & 2025–26)',
        `Optional tax planning add-on (total ${formatPrice(planningTotal)} incl. GST)`,
      ],
      ctaLabel: 'Start Filing',
      ctaHref: '/upload',
      highlighted: true,
      external: false,
    },
    {
      name: 'Expert CA Assisted',
      badge: 'CA Review',
      price: formatPrice(expertTotal),
      subtext: 'All-inclusive verified filing assistance',
      description: 'Work with a filing specialist for end-to-end return preparation, review, and submission support.',
      features: [
        'Dedicated return review before submission',
        'Guidance on Chapter VI-A & Form 16 reconciliation',
        'PayU verified checkout flow',
        `Or book a 30-min live guidance call (${formatPrice(plans?.guidance_call.total ?? 236)})`,
      ],
      ctaLabel: 'Compare in Workspace',
      ctaHref: '/select-plan',
      highlighted: false,
      external: false,
    },
    {
      name: 'Investments & Specialist',
      badge: 'Custom Quote',
      price: 'Request Quote',
      subtext: 'Scoped by statements & income complexity',
      description: 'For domestic shares, mutual fund capital gains (ITR-2), business/freelance (ITR-3/4), crypto, or foreign assets.',
      features: [
        'Automatic capital gains detection during review',
        'Statement & transaction scope assessment',
        'Business, F&O, VDA, or NRI enquiry support',
        'Transparent quote before engagement',
      ],
      ctaLabel: 'Ask About Specialist Filing',
      ctaHref: serviceInquiryHref('Investments or Specialist tax filing'),
      highlighted: false,
      external: true,
    },
  ];

  return (
    <section id="pricing" aria-labelledby="pricing-title" className="scroll-mt-20 py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <span className="badge badge-navy">Transparent Pricing</span>
            <h2 id="pricing-title" className="mt-3 font-heading text-3xl font-extrabold tracking-tight text-[#092645] sm:text-4xl">
              Start preparation free. Pay only when ready to file.
            </h2>
            <p className="mt-3 text-base text-[#475569]">
              Every price matches our server-verified checkout catalog, with GST calculated transparently.
            </p>
          </div>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#092645] underline-offset-4 hover:underline"
          >
            <span>Use interactive plan finder</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {tiers.map((tier) => (
            <article
              key={tier.name}
              className={
                tier.highlighted
                  ? 'flex flex-col rounded-xl border-2 border-[#092645] bg-white p-6 shadow-md sm:p-7'
                  : 'flex flex-col rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-2xs sm:p-7'
              }
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-heading text-xl font-bold text-[#092645]">{tier.name}</h3>
                <span className={tier.highlighted ? 'badge badge-orange' : 'badge badge-navy'}>
                  {tier.badge}
                </span>
              </div>

              <div className="mt-5 border-b border-[#E2E8F0] pb-5">
                <p className="font-heading text-3xl font-extrabold tracking-tight text-[#092645] tabular-nums">
                  {tier.price}
                </p>
                <p className="mt-1 text-xs font-medium text-[#64748B]">{tier.subtext}</p>
                <p className="mt-3 text-sm leading-relaxed text-[#475569]">{tier.description}</p>
              </div>

              <ul className="my-6 flex-1 space-y-3 text-sm text-[#092645]">
                {tier.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F58220]" aria-hidden="true" />
                    <span className="text-[#475569]">{feat}</span>
                  </li>
                ))}
              </ul>

              {tier.external ? (
                <a
                  href={tier.ctaHref}
                  className="btn-secondary w-full"
                >
                  <span>{tier.ctaLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : (
                <Link
                  href={tier.ctaHref}
                  className={tier.highlighted ? 'btn-primary w-full' : 'btn-navy w-full'}
                >
                  <span>{tier.ctaLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
