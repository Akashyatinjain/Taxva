import type { Metadata } from 'next';
import Link from 'next/link';
import { FileText, KeyRound, MessageSquare } from 'lucide-react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { Alert, Badge, Card } from '@/components/ui';
import { BRAND_NAME } from '@/lib/brand';

export const metadata: Metadata = { title: `Security and privacy | ${BRAND_NAME}` };

const topics = [
  {
    icon: KeyRound,
    title: 'Account access',
    description:
      'Sign in with email or Google Sign-In to import Form 16 or manage your saved tax preparation draft. Public calculators and the sample GST workspace work without signing in.',
  },
  {
    icon: FileText,
    title: 'Form 16 import',
    description:
      'TAXVA extracts salary, 80C, and TDS details from uploaded PDFs (up to 8 MB each) to prefill your draft. When AI extraction is enabled, unreadable PDFs may send extracted text to Google Gemini. Verify every figure on the Review screen.',
  },
  {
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
        <section className="border-b border-[#E2E8F0] bg-[#092645] py-12 text-white sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <Badge variant="orange">Data Disclosures</Badge>
            <h1 className="mt-3 font-heading text-3xl font-extrabold tracking-tight sm:text-5xl">
              Security and privacy
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Clear disclosures on how {BRAND_NAME} handles your account credentials, tax documents, and AI assistant conversations.
            </p>
          </div>
        </section>

        <div className="mx-auto max-w-6xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-5 md:grid-cols-3">
            {topics.map(({ icon: Icon, title, description }) => (
              <Card key={title} className="p-6">
                <span className="grid size-10 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 font-heading text-xl font-bold text-[#092645]">{title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">{description}</p>
              </Card>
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
