import type { Metadata } from 'next';
import { ArrowDown, ArrowUpRight, CalendarDays, CircleAlert, CircleCheck, FileText, Layers } from 'lucide-react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { Badge } from '@/components/ui';
import { serviceInquiryHref } from '@/lib/marketing';
import { GstWorkspace } from './gst-workspace';
import { reconciliation, rupees, totals } from './sample-data';
import { BRAND_NAME } from '@/lib/brand';

export const metadata: Metadata = {
  title: `GST Workspace Preview | ${BRAND_NAME}`,
  description: `Explore a sample GST workflow for GSTR-1, GSTR-2B reconciliation, and GSTR-3B review in ${BRAND_NAME}.`,
};

const gstPortal = 'https://www.gst.gov.in/';

export default function GstFilingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />

      <main className="flex-1">
        <section aria-labelledby="gst-filing-title" className="border-b border-[#E2E8F0] bg-[#092645] text-white">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-14 lg:px-8 lg:py-20">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-md border border-[#F58220]/30 bg-[#153B60] px-3 py-1.5 text-xs font-semibold text-[#FFA654]">
                <Layers className="h-4 w-4" aria-hidden="true" />
                <span>GST Workspace Preview</span>
              </div>
              <h1 id="gst-filing-title" className="mt-4 max-w-2xl font-heading text-3xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl">
                Review your GST returns with{' '}
                <span className="text-[#FFA654]">every invoice in view.</span>
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Explore a GSTR-1 sales summary, find purchase invoice discrepancies in GSTR-2B, and see what carries into GSTR-3B review.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-4">
                <a href="#workspace" className="btn-primary">
                  <span>Try Sample Workspace</span>
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href={gstPortal}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/25 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/10"
                >
                  <span>Official GST Portal</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
              <p className="mt-4 text-xs text-slate-300">
                This interactive workspace uses sample records only for previewing reconciliation flows.
              </p>
            </div>

            <div className="rounded-xl border border-white/15 bg-[#153B60]/70 p-5 shadow-lg sm:p-6 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-4">
                <p className="flex items-center gap-2 font-heading text-sm font-bold">
                  <FileText className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
                  <span>Sample Return Overview</span>
                </p>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
                  <CalendarDays className="h-4 w-4" aria-hidden="true" /> October 2026
                </span>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-white/10 bg-[#092645]/60 p-4">
                  <p className="text-xs text-slate-300">Taxable sales</p>
                  <p className="mt-1.5 font-heading text-xl font-bold tabular-nums sm:text-2xl">{rupees(totals.sales)}</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-[#092645]/60 p-4">
                  <p className="text-xs text-slate-300">Matched purchase GST</p>
                  <p className="mt-1.5 font-heading text-xl font-bold tabular-nums sm:text-2xl">{rupees(totals.matchedTax)}</p>
                </div>
              </div>
              <div className="mt-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 text-emerald-300">
                    <CircleCheck className="h-4 w-4" aria-hidden="true" /> {totals.matchedCount} matched
                  </span>
                  <span className="flex items-center gap-1.5 text-[#FFA654]">
                    <CircleAlert className="h-4 w-4" aria-hidden="true" /> {totals.reviewCount} need review
                  </span>
                </div>
                <div className="mt-3 flex h-2 gap-1.5" aria-hidden="true">
                  {reconciliation.map(({ invoice, status }) => (
                    <span
                      key={invoice}
                      className={status === 'Matched' ? 'flex-1 rounded bg-emerald-400' : 'flex-1 rounded bg-[#F58220]'}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="workspace" aria-labelledby="gst-workspace-title" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-12 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <Badge variant="navy">Sample Dataset</Badge>
              <h2 id="gst-workspace-title" className="mt-2 font-heading text-2xl font-extrabold tracking-tight text-[#092645] sm:text-3xl">
                GST return workspace
              </h2>
              <p className="mt-1 text-sm text-[#475569]">Fictional business records for October 2026</p>
            </div>
          </div>

          <GstWorkspace />

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5 text-sm">
            <a
              href="https://tutorial.gst.gov.in/userguide/returns/FAQ_gstr2b.htm"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[#092645] hover:underline"
            >
              <span>Official GSTR-2B guide</span>
              <ArrowUpRight className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
            </a>
            <a
              href={serviceInquiryHref('GST auto-filing')}
              className="inline-flex items-center gap-1.5 font-semibold text-[#092645] hover:underline"
            >
              <span>Ask {BRAND_NAME} about live filing</span>
              <ArrowUpRight className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
            </a>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
