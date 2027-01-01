import type { Metadata } from 'next';
import Link from 'next/link';
import { FileText, KeyRound, MessageSquare } from 'lucide-react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { PublicPageHero } from '@/components/PublicPageHero';
import { Alert } from '@/components/ui';
import { BRAND_NAME } from '@/lib/brand';

export const metadata: Metadata = { title: `Security and privacy | ${BRAND_NAME}` };

const topics = [
  {
    num: '01',
    icon: KeyRound,
    title: 'Account access',
    description:
      'Sign in with email or Google Sign-In to import Form 16 or manage your saved tax preparation draft. Public calculators and the sample GST workspace work without signing in.',
  },
  {
    num: '02',
    icon: FileText,
    title: 'Form 16 import',
    description:
      'TAXVA extracts salary, 80C, and TDS details from uploaded PDFs (up to 8 MB each) to prefill your draft. When AI extraction is enabled, unreadable PDFs may send extracted text to Google Gemini. Verify every figure on the Review screen.',
  },
  {
    num: '03',
    icon: MessageSquare,
    title: 'AI assistant',
    description:
      'The AI assistant sends your chat queries to generate responses. Always keep PAN numbers, passwords, OTPs, and sensitive personal documents out of chat messages.',
  },
];

export default function TrustPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />
      <main className="flex-1">
        <PublicPageHero
          badge="Data Disclosures"
          title="Security and privacy"
          description={`Clear disclosures on how ${BRAND_NAME} handles your account credentials, tax documents, and AI assistant conversations.`}
          breadcrumbLabel="Security & Privacy"
          maxWidthClass="max-w-6xl"
        />

        <div className="mx-auto max-w-6xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-px overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#E2E8F0] shadow-[0_1px_2px_rgba(9,38,69,0.04)] md:grid-cols-3">
            {topics.map(({ num, icon: Icon, title, description }) => (
              <section key={title} className="bg-white p-6 sm:p-7">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold tracking-wider text-[#64748B]">{num}</span>
                  <Icon className="h-5 w-5 text-[#F58220]" aria-hidden="true" />
                </div>
                <h2 className="mt-4 font-heading text-xl font-bold text-[#092645]">{title}</h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">{description}</p>
              </section>
            ))}
          </div>

          <Alert variant="info" title="Questions or data requests">
            Read our{' '}
            <Link href="/privacy" className="font-semibold underline">
              Privacy Policy
            </Link>{' '}
            and{' '}
            <Link href="/terms" className="font-semibold underline">
              Terms &amp; Conditions
            </Link>
            , or{' '}
            <Link href="/contact" className="font-semibold underline">
              contact {BRAND_NAME}
            </Link>
            .
          </Alert>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
