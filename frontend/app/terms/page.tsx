import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { PublicPageHero } from '@/components/PublicPageHero';
import { BRAND_NAME, COMPANY_NAME } from '@/lib/brand';
import { SUPPORT_EMAIL } from '@/lib/marketing';

export const metadata: Metadata = {
  title: `Terms & Conditions | ${BRAND_NAME}`,
  description: `Terms of use for the ${BRAND_NAME} tax preparation and compliance platform.`,
};

const terms = [
  {
    num: '01',
    title: 'Platform Scope',
    body: `${BRAND_NAME} (${COMPANY_NAME}) provides income tax preparation, Form 16 extraction, tax regime calculation estimators, and sample GST workflow tools. Users are responsible for reviewing and confirming all figures before filing any return with the Income Tax Department.`,
  },
  {
    num: '02',
    title: 'ITR-1 Eligibility Boundaries',
    body: `Automated self-preparation and ITR-1 JSON draft export cover resident individuals with total ordinary income up to ₹50,00,000 and no capital gains or business income. Taxpayers with capital gains, business profits, crypto, or foreign assets should use specialist channels.`,
  },
  {
    num: '03',
    title: 'AI & Estimator Guidance',
    body: `AI assistant outputs and calculator estimates are provided for informational guidance and convenience only and do not constitute formal legal or statutory Chartered Accountant representation unless separately contracted under an Expert plan.`,
  },
  {
    num: '04',
    title: 'Payments & Availability',
    body: `All filing plans include applicable GST and are initiated via PayU checkout. Direct ERI filing and prefill actions depend on configured provider availability.`,
  },
];

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />
      <main className="flex-1">
        <PublicPageHero
          badge="Legal & Compliance"
          title="Terms & Conditions"
          description={`Governing use of ${BRAND_NAME} services operated by ${COMPANY_NAME}.`}
          breadcrumbLabel="Terms & Conditions"
          maxWidthClass="max-w-4xl"
        />

        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(9,38,69,0.04)]">
            {terms.map((item) => (
              <section key={item.title} className="grid gap-2 p-6 sm:grid-cols-12 sm:gap-6 sm:p-7">
                <div className="sm:col-span-4">
                  <span className="font-mono text-xs font-bold text-[#9A4A07]">CLAUSE {item.num}</span>
                  <h2 className="mt-1 font-heading text-base font-bold text-[#092645] sm:text-lg">
                    {item.title}
                  </h2>
                </div>
                <p className="text-sm leading-relaxed text-[#475569] sm:col-span-8">{item.body}</p>
              </section>
            ))}
          </div>

          <p className="mt-6 text-sm text-[#475569]">
            Questions regarding these terms may be sent to{' '}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-[#092645] underline">
              {SUPPORT_EMAIL}
            </a>{' '}
            or via{' '}
            <Link href="/contact" className="font-semibold text-[#092645] underline">
              Contact support
            </Link>
            .
          </p>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
