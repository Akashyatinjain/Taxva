import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { Badge, Card } from '@/components/ui';
import { BRAND_NAME, COMPANY_NAME } from '@/lib/brand';
import { SUPPORT_EMAIL } from '@/lib/marketing';

export const metadata: Metadata = {
  title: `Terms & Conditions | ${BRAND_NAME}`,
  description: `Terms of use for the ${BRAND_NAME} tax preparation and compliance platform.`,
};

const terms = [
  {
    title: '1. Platform Scope',
    body: `${BRAND_NAME} (${COMPANY_NAME}) provides income tax preparation, Form 16 extraction, tax regime calculation estimators, and sample GST workflow tools. Users are responsible for reviewing and confirming all figures before filing any return with the Income Tax Department.`,
  },
  {
    title: '2. ITR-1 Eligibility Boundaries',
    body: `Automated self-preparation and ITR-1 JSON draft export cover resident individuals with total ordinary income up to ₹50,00,000 and no capital gains or business income. Taxpayers with capital gains, business profits, crypto, or foreign assets should use specialist channels.`,
  },
  {
    title: '3. AI & Estimator Guidance',
    body: `AI assistant outputs and calculator estimates are provided for informational guidance and convenience only and do not constitute formal legal or statutory Chartered Accountant representation unless separately contracted under an Expert plan.`,
  },
  {
    title: '4. Payments & Availability',
    body: `All filing plans include applicable GST and are initiated via PayU checkout. Direct ERI filing and prefill actions depend on configured provider availability.`,
  },
];

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />
      <main className="flex-1">
        <section className="border-b border-[#E2E8F0] bg-[#092645] py-12 text-white sm:py-14">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <Badge variant="orange">Legal &amp; Compliance</Badge>
            <h1 className="mt-3 font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
              Terms &amp; Conditions
            </h1>
            <p className="mt-3 text-sm text-slate-300 sm:text-base">
              Governing use of {BRAND_NAME} services operated by {COMPANY_NAME}.
            </p>
          </div>
        </section>

        <div className="mx-auto max-w-4xl space-y-5 px-4 py-12 sm:px-6 lg:px-8">
          {terms.map((item) => (
            <Card key={item.title} className="p-6">
              <h2 className="font-heading text-lg font-bold text-[#092645]">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">{item.body}</p>
            </Card>
          ))}
          <p className="text-sm text-[#475569]">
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
