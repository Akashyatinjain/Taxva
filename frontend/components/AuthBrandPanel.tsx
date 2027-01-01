import Link from 'next/link';
import { ClipboardCheck, FileText, Lock, Scale } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { BRAND_NAME, BRAND_TAGLINE_HI } from '@/lib/brand';

const steps = [
  {
    num: '01',
    icon: FileText,
    title: 'Import Form 16 PDFs',
    detail: 'Extract salary and TDS from up to five employers automatically.',
  },
  {
    num: '02',
    icon: ClipboardCheck,
    title: 'Verify Every Figure',
    detail: 'Review and edit deductions, interest income, and tax credits.',
  },
  {
    num: '03',
    icon: Scale,
    title: 'Compare Tax Regimes',
    detail: 'Evaluate Old vs New (Sec 115BAC) estimates side by side.',
  },
];

export function AuthBrandPanel() {
  return (
    <aside className="hidden w-[44%] shrink-0 flex-col justify-between border-r border-[#153B60] bg-[#092645] bg-grid-navy p-10 text-white lg:flex xl:p-14">
      <div className="space-y-9">
        <Logo size="md" surface="dark" />

        <div className="space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#153B60] px-3 py-1 text-xs font-semibold text-[#FFA654]">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Authenticated Tax Workspace</span>
          </span>
          <h2 className="font-heading text-3xl leading-[1.15] font-extrabold tracking-tight xl:text-4xl">
            Prepare your return in{' '}
            <span className="text-[#FFA654]">one unified workspace.</span>
          </h2>
          <p className="font-hindi text-sm font-medium text-slate-300">{BRAND_TAGLINE_HI}</p>
        </div>

        {/* Connected Vertical Step Rail */}
        <ol className="relative space-y-6 border-l border-white/15 pl-6">
          {steps.map(({ num, icon: Icon, title, detail }) => (
            <li key={title} className="relative">
              <span
                className="absolute -left-[37px] grid size-6 place-items-center rounded-md border border-[#F58220] bg-[#092645] font-mono text-[10px] font-bold text-[#FFA654]"
                aria-hidden="true"
              >
                {num}
              </span>
              <div className="flex items-start gap-3">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#F58220]" aria-hidden="true" />
                <div>
                  <p className="font-heading text-sm font-bold text-white">{title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">{detail}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-6 text-xs text-slate-300">
        <span>{BRAND_NAME} Tax &amp; Compliance Platform</span>
        <div className="flex items-center gap-4">
          <Link href="/trust" className="font-semibold text-white underline-offset-4 hover:underline">
            Security &amp; Privacy
          </Link>
          <Link href="/contact" className="font-semibold text-white underline-offset-4 hover:underline">
            Support
          </Link>
        </div>
      </div>
    </aside>
  );
}
