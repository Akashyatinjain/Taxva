import type { Metadata } from 'next';
import { ArrowUpRight } from 'lucide-react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { Badge } from '@/components/ui';
import { BRAND_NAME, COMPANY_NAME } from '@/lib/brand';
import { serviceInquiryHref } from '@/lib/marketing';

export const metadata: Metadata = { title: `Careers at ${BRAND_NAME}` };

export default function CareersPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="rounded-xl bg-[#092645] px-6 py-12 text-white sm:px-10 sm:py-14">
          <Badge variant="orange">Careers</Badge>
          <h1 className="mt-3 font-heading text-3xl font-extrabold tracking-tight sm:text-5xl">
            Careers at {BRAND_NAME}
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
            Interested in building tax preparation and compliance software with {COMPANY_NAME}? Email our team to ask about current openings.
          </p>
          <a href={serviceInquiryHref('careers')} className="btn-primary mt-7">
            <span>Email About Careers</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
