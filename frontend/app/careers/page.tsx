import type { Metadata } from 'next';
import { ArrowUpRight } from 'lucide-react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { PublicPageHero } from '@/components/PublicPageHero';
import { BRAND_NAME, COMPANY_NAME } from '@/lib/brand';
import { serviceInquiryHref } from '@/lib/marketing';

export const metadata: Metadata = { title: `Careers at ${BRAND_NAME}` };

export default function CareersPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />
      <main className="flex-1">
        <PublicPageHero
          badge="Careers"
          title={`Careers at ${BRAND_NAME}`}
          description={`Interested in building tax preparation and compliance software with ${COMPANY_NAME}? Email our team to ask about current openings.`}
          breadcrumbLabel="Careers"
          maxWidthClass="max-w-5xl"
          actions={
            <a href={serviceInquiryHref('careers')} className="btn-primary">
              <span>Email About Careers</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          }
        />

        <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-6 sm:p-8">
            <h2 className="font-heading text-lg font-bold text-[#092645]">How to Apply</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#475569]">
              Send your profile, portfolio, or domain focus (full-stack TypeScript/Next.js, Python FastAPI, Indian income tax compliance, or CA operations) via email above. We review applications directly without third-party recruiting portals.
            </p>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
