import Link from 'next/link';
import { ClipboardCheck, FileText, Lock, Scale } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { BRAND_NAME, BRAND_TAGLINE_HI } from '@/lib/brand';

const steps = [
  {
    icon: FileText,
    title: 'Import Form 16 PDFs',
    detail: 'Extract salary and TDS from up to five employers automatically.',
  },
  {
    icon: ClipboardCheck,
    title: 'Verify Every Figure',
    detail: 'Review and edit deductions, interest income, and tax credits.',
  },
  {
    icon: Scale,
    title: 'Compare Tax Regimes',
    detail: 'Evaluate Old vs New (Sec 115BAC) estimates side by side.',
  },
];

export function AuthBrandPanel() {
  return (
    <aside className="hidden w-[44%] shrink-0 flex-col justify-between bg-[#092645] p-10 text-white lg:flex xl:p-14">
      <div className="space-y-8">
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

        <ul className="space-y-4">
          {steps.map(({ icon: Icon, title, detail }) => (
            <li
              key={title}
              className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-[#153B60]/50 p-4"
            >
              <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-[#F58220] text-[#092645]">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-heading text-sm font-bold text-white">{title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-300">{detail}</p>
              </div>
            </li>
          ))}
        </ul>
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
