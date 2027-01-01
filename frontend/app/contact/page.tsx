import type { Metadata } from 'next';
import { ArrowUpRight, Building2, Mail } from 'lucide-react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { PublicPageHero } from '@/components/PublicPageHero';
import { Alert } from '@/components/ui';
import { BRAND_NAME } from '@/lib/brand';
import { serviceInquiryHref, SUPPORT_EMAIL } from '@/lib/marketing';

export const metadata: Metadata = {
  title: `Contact ${BRAND_NAME}`,
  description: `Email ${BRAND_NAME} for support with tax preparation or to ask about business compliance services.`,
};

const contacts = [
  {
    tag: 'Product Desk',
    icon: Mail,
    title: 'Account & Product Support',
    description: 'Get help with sign-in, Form 16 import, PayU checkout, calculators, or the GST preview workspace.',
    email: SUPPORT_EMAIL,
    href: serviceInquiryHref('product support'),
  },
  {
    tag: 'Enterprise Desk',
    icon: Building2,
    title: 'Business & Compliance Enquiries',
    description: 'Discuss specialist ITR-2/3/4 returns, GST compliance workflows, TDS/TCS, or enterprise enquiries.',
    email: 'enterprise@taxva.in',
    href: 'mailto:enterprise@taxva.in',
  },
];

export default function ContactPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />
      <main className="flex-1">
        <PublicPageHero
          badge="Support Desk"
          title={`Contact ${BRAND_NAME}`}
          description="Reach our product support or enterprise compliance teams directly by email."
          breadcrumbLabel="Contact"
          maxWidthClass="max-w-6xl"
        />

        <div className="mx-auto max-w-6xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-px overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#E2E8F0] shadow-[0_1px_2px_rgba(9,38,69,0.04)] md:grid-cols-2">
            {contacts.map(({ tag, icon: Icon, title, description, email, href }) => (
              <section key={email} className="flex flex-col justify-between bg-white p-6 sm:p-8">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#9A4A07]">{tag}</span>
                    <Icon className="h-5 w-5 text-[#153B60]" aria-hidden="true" />
                  </div>
                  <h2 className="mt-4 font-heading text-xl font-bold text-[#092645]">{title}</h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">{description}</p>
                </div>

                <div className="mt-6 border-t border-[#E2E8F0] pt-4">
                  <a
                    href={href}
                    className="inline-flex min-h-[38px] items-center gap-2 text-sm font-bold break-all text-[#092645] underline-offset-4 hover:underline"
                  >
                    <span>{email}</span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[#F58220]" aria-hidden="true" />
                  </a>
                </div>
              </section>
            ))}
          </div>

          <Alert variant="warning" title="Protect sensitive identifiers">
            Keep PAN numbers, passwords, Aadhaar OTPs, and unredacted tax documents out of email messages.
          </Alert>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
