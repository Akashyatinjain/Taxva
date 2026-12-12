import type { Metadata } from 'next';
import { ArrowUpRight, Building2, Mail } from 'lucide-react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { Alert, Badge, Card } from '@/components/ui';
import { BRAND_NAME } from '@/lib/brand';
import { serviceInquiryHref, SUPPORT_EMAIL } from '@/lib/marketing';

export const metadata: Metadata = {
  title: `Contact ${BRAND_NAME}`,
  description: `Email ${BRAND_NAME} for support with tax preparation or to ask about business compliance services.`,
};

const contacts = [
  {
    icon: Mail,
    title: 'Account & Product Support',
    description: 'Get help with sign-in, Form 16 import, PayU checkout, calculators, or the GST preview workspace.',
    email: SUPPORT_EMAIL,
    href: serviceInquiryHref('product support'),
  },
  {
    icon: Building2,
    title: 'Business & Compliance Enquiries',
    description: 'Discuss specialist ITR-2/3/4 returns, GST compliance workflows, TDS/TCS, or enterprise enquiries.',
    email: 'enterprise@nextax.in',
    href: 'mailto:enterprise@nextax.in',
  },
];

export default function ContactPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />
      <main className="flex-1">
        <section className="border-b border-[#E2E8F0] bg-[#092645] py-12 text-white sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <Badge variant="orange">Support Desk</Badge>
            <h1 className="mt-3 font-heading text-3xl font-extrabold tracking-tight sm:text-5xl">
              Contact {BRAND_NAME}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Reach our product support or enterprise compliance teams by email.
            </p>
          </div>
        </section>

        <div className="mx-auto max-w-6xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-5 md:grid-cols-2">
            {contacts.map(({ icon: Icon, title, description, email, href }) => (
              <Card key={email} className="p-6">
                <span className="grid size-10 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 font-heading text-xl font-bold text-[#092645]">{title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">{description}</p>
                <a
                  href={href}
                  className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#092645] underline-offset-4 hover:underline"
                >
                  <span>{email}</span>
                  <ArrowUpRight className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
                </a>
              </Card>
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
