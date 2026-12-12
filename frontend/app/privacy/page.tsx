import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { Badge, Card } from '@/components/ui';
import { BRAND_NAME, COMPANY_NAME } from '@/lib/brand';
import { SUPPORT_EMAIL } from '@/lib/marketing';

export const metadata: Metadata = {
  title: `Privacy Policy | ${BRAND_NAME}`,
  description: `How ${BRAND_NAME} handles account information, Form 16 PDFs, and AI assistant conversations.`,
};

const sections = [
  {
    title: '1. Account & Authentication Data',
    body: `When you register or sign in with Google via Firebase Authentication, ${COMPANY_NAME} stores your name and email address to manage your authenticated preparation session.`,
  },
  {
    title: '2. Form 16 & Tax Profile Figures',
    body: `Uploaded Form 16 PDFs (up to 8 MB per file) are parsed to extract salary, employer details, Section 80C deductions, and TDS figures into your tax profile. When rule-based extraction is incomplete and AI parsing is enabled, extracted document text may be processed via Google Gemini. Always verify figures on the Review screen.`,
  },
  {
    title: '3. AI Tax Assistant Privacy',
    body: `Messages sent to the ${BRAND_NAME} AI assistant are transmitted to generate responses. Do not enter PAN numbers, passwords, Aadhaar numbers, OTPs, or sensitive documents into chat prompts.`,
  },
  {
    title: '4. Payment Verification',
    body: `Filing plan and guidance payments are processed through PayU and verified server-side via cryptographic hash checks before filing access is granted.`,
  },
];

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />
      <main className="flex-1">
        <section className="border-b border-[#E2E8F0] bg-[#092645] py-12 text-white sm:py-14">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <Badge variant="orange">Legal &amp; Compliance</Badge>
            <h1 className="mt-3 font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">Privacy Policy</h1>
            <p className="mt-3 text-sm text-slate-300 sm:text-base">
              Operated by {COMPANY_NAME}.
            </p>
          </div>
        </section>

        <div className="mx-auto max-w-4xl space-y-5 px-4 py-12 sm:px-6 lg:px-8">
          {sections.map((section) => (
            <Card key={section.title} className="p-6">
              <h2 className="font-heading text-lg font-bold text-[#092645]">{section.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">{section.body}</p>
            </Card>
          ))}
          <p className="text-sm text-[#475569]">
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
