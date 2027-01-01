import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { PublicPageHero } from '@/components/PublicPageHero';
import { BRAND_NAME, COMPANY_NAME } from '@/lib/brand';
import { SUPPORT_EMAIL } from '@/lib/marketing';

export const metadata: Metadata = {
  title: `Privacy Policy | ${BRAND_NAME}`,
  description: `How ${BRAND_NAME} handles account information, Form 16 PDFs, and AI assistant conversations.`,
};

const sections = [
  {
    num: '01',
    title: 'Account & Authentication Data',
    body: `When you register or sign in with Google, ${COMPANY_NAME} stores your name and email address to manage your authenticated preparation session.`,
  },
  {
    num: '02',
    title: 'Form 16 & Tax Profile Figures',
    body: `Uploaded Form 16 PDFs (up to 8 MB per file) are parsed to extract salary, employer details, Section 80C deductions, and TDS figures into your tax profile. When rule-based extraction is incomplete and AI parsing is enabled, extracted document text may be processed via Google Gemini. Always verify figures on the Review screen.`,
  },
  {
    num: '03',
    title: 'AI Tax Assistant Privacy',
    body: `Messages sent to the ${BRAND_NAME} AI assistant are transmitted to generate responses. Do not enter PAN numbers, passwords, Aadhaar numbers, OTPs, or sensitive documents into chat prompts.`,
  },
  {
    num: '04',
    title: 'Payment Verification',
    body: `Filing plan and guidance payments are processed through PayU and verified server-side via cryptographic hash checks before filing access is granted.`,
  },
];

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />
      <main className="flex-1">
        <PublicPageHero
          badge="Legal & Compliance"
          title="Privacy Policy"
          description={`Operated by ${COMPANY_NAME}.`}
          breadcrumbLabel="Privacy Policy"
          maxWidthClass="max-w-4xl"
        />

        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(9,38,69,0.04)]">
            {sections.map((section) => (
              <section key={section.title} className="grid gap-2 p-6 sm:grid-cols-12 sm:gap-6 sm:p-7">
                <div className="sm:col-span-4">
                  <span className="font-mono text-xs font-bold text-[#9A4A07]">SECTION {section.num}</span>
                  <h2 className="mt-1 font-heading text-base font-bold text-[#092645] sm:text-lg">
                    {section.title}
                  </h2>
                </div>
                <p className="text-sm leading-relaxed text-[#475569] sm:col-span-8">{section.body}</p>
              </section>
            ))}
          </div>

          <p className="mt-6 text-sm text-[#475569]">
            For privacy or account requests, email{' '}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-[#092645] underline">
              {SUPPORT_EMAIL}
            </a>{' '}
            or read{' '}
            <Link href="/trust" className="font-semibold text-[#092645] underline">
              Security and privacy disclosures
            </Link>
            .
          </p>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
