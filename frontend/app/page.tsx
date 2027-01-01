import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Calculator,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileText,
  Layers,
  Lock,
  Mail,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Upload,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { HomeShowcase } from '@/components/HomeShowcase';
import { HomePricing } from '@/components/HomePricing';
import { HomeFaq } from '@/components/HomeFaq';
import { HomeChatbotIsland } from '@/components/HomeChatbotIsland';
import { BRAND_NAME, BRAND_TAGLINE_HI } from '@/lib/brand';
import { serviceInquiryHref } from '@/lib/marketing';

const trustPillars = [
  {
    icon: Lock,
    title: 'Secure document handling',
    detail: 'PDF magic-byte and 8 MB size verification with authenticated session access.',
  },
  {
    icon: UserCheck,
    title: 'Optional CA assistance',
    detail: 'Book expert return review or a live 30-minute guided filing call when needed.',
  },
  {
    icon: ClipboardCheck,
    title: 'Guided filing flow',
    detail: 'Clear step-by-step progression from PAN or Form 16 import through export.',
  },
  {
    icon: Sparkles,
    title: 'AI-assisted extraction',
    detail: 'Rule-based Form 16 parsing with Gemini fallback and manual review before filing.',
  },
  {
    icon: Layers,
    title: 'Tax & GST tools',
    detail: 'AY 2026–27 & 2025–26 calculators alongside an interactive GST reconciliation preview.',
  },
];

const services = [
  {
    num: '01',
    icon: FileText,
    title: 'Income Tax Return Filing',
    description:
      'Import single or multi-employer Form 16 PDFs, review salary and TDS details, and prepare ITR-1 returns.',
    href: '/upload',
    action: 'Start ITR Preparation',
  },
  {
    num: '02',
    icon: Scale,
    title: 'Individual Tax Optimization',
    description:
      'Compare Old and New (Sec 115BAC) regimes with standard deduction, Section 80C, 24(b), and 87A marginal relief.',
    href: '/tax-calculator',
    action: 'Compare Regimes',
  },
  {
    num: '03',
    icon: TrendingUp,
    title: 'Capital Gains Assistance',
    description:
      'Automatic ITR-2 scope detection for shares and mutual funds with quote-based review options.',
    href: '/pricing#plan-1',
    action: 'Explore Investment Filing',
  },
  {
    num: '04',
    icon: UserCheck,
    title: 'Expert CA Assistance',
    description:
      'Choose full expert-assisted filing or schedule a 30-minute live guidance call via PayU checkout.',
    href: '/pricing',
    action: 'View Expert Options',
  },
  {
    num: '05',
    icon: Layers,
    title: 'Business & GST Workspace',
    description:
      'Test GSTR-1 sales summaries, GSTR-2B invoice matching, and GSTR-3B review with sample data.',
    href: '/gst-filing',
    action: 'Open GST Preview',
  },
  {
    num: '06',
    icon: Calculator,
    title: 'Advance Tax & Planning',
    description:
      'Calculate quarterly advance tax instalments, HRA exemptions, NPS contributions, and SIP projections.',
    href: '/advance-tax-calculator',
    action: 'Open Advance Tax Tool',
  },
];

const inquiryTopics = [
  'Direct e-filing',
  'TDS and TCS',
  'Business tax returns',
  'Crypto and international tax',
  'CA practice portal',
  'WhatsApp updates',
  'Company setup and accounting',
];

const howItWorksSteps = [
  {
    step: '01',
    icon: UserPlus,
    title: 'Create your account',
    description: 'Sign up with email or Google Sign-In to open your private tax preparation workspace.',
    href: '/signup',
  },
  {
    step: '02',
    icon: Upload,
    title: 'Upload tax documents',
    description: 'Import up to 5 Form 16 PDFs together or verify PAN and OTP options for prefill.',
    href: '/upload',
  },
  {
    step: '03',
    icon: FileCheck2,
    title: 'Review extracted info',
    description: 'Check employer totals, gross salary, Section 80C deductions, and TDS; edit any figure.',
    href: '/review',
  },
  {
    step: '04',
    icon: Scale,
    title: 'Compare tax regimes',
    description: 'Compare Old and New regime liabilities, rebates, and estimated refund or tax payable.',
    href: '/compare',
  },
  {
    step: '05',
    icon: CheckCircle2,
    title: 'Complete filing',
    description: 'Proceed through PayU checkout to download draft ITR-1 JSON or submit and e-verify.',
    href: '/export',
  },
];

const editorialComparisons = [
  {
    aspect: 'Document ingestion',
    legacy: 'Manual entry from multi-page Form 16 PDFs across employers',
    taxva: 'Structured PDF extraction (up to 5 employers) with editable review',
  },
  {
    aspect: 'Regime selection',
    legacy: 'Guessing between Old Regime deductions and Section 115BAC slabs',
    taxva: 'Side-by-side calculation with Section 87A rebate & marginal relief',
  },
  {
    aspect: 'Eligibility checks',
    legacy: 'Silent rejections after spending time filling forms',
    taxva: 'Immediate capital gains & ₹50L threshold checks before export',
  },
  {
    aspect: 'Pricing clarity',
    legacy: 'Surprise fees uncovered at the final step',
    taxva: 'Free preparation & server-verified GST breakdown before PayU checkout',
  },
];

const calculators = [
  { tag: 'Income Tax', title: 'Income Tax Calculator', detail: 'Old vs New regime comparison (AY 2026–27 & 2025–26)', href: '/tax-calculator' },
  { tag: 'Advance Tax', title: 'Advance Tax Calculator', detail: 'Quarterly June, Sept, Dec & March instalment targets', href: '/advance-tax-calculator' },
  { tag: 'Sec 10(13A)', title: 'HRA Exemption Calculator', detail: 'Metro & non-metro House Rent Allowance estimator', href: '/hra-calculator' },
  { tag: 'Sec 80CCD', title: 'NPS Pension Calculator', detail: 'Retirement corpus & Sec 80CCD(1B) deduction planner', href: '/nps-calculator' },
  { tag: 'Compounding', title: 'SIP Returns Calculator', detail: 'Systematic monthly investment projection & breakdown', href: '/sip-calculator' },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />

      <main className="flex-1">
        {/* B. Institutional Split-Layout Hero */}
        <section aria-labelledby="home-title" className="relative overflow-hidden border-b border-[#E2E8F0] bg-white bg-grid-subtle">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-20">
            {/* Left Side */}
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-md border border-[#F58220]/30 bg-[#FFF2E6] px-3 py-1.5 text-xs font-semibold text-[#9A4A07]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#F58220]" aria-hidden="true" />
                <span>Tax &amp; Compliance Platform · AY 2026–27 Ready</span>
              </div>

              <h1 id="home-title" className="hero-title mt-5 text-[#092645]">
                Simplifying Taxes.{' '}
                <span className="text-[#153B60]">Empowering Your Future.</span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-[#475569] sm:text-lg">
                Prepare your income tax return with clarity. Upload Form 16 PDFs, verify deductions, compare Old and New regimes, and manage compliance workflows in one structured platform.
              </p>

              <p className="font-hindi mt-3 text-sm font-semibold text-[#092645]">
                {BRAND_TAGLINE_HI}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link href="/upload" className="btn-primary px-6 py-3 text-sm sm:text-base">
                  <span>Start Filing</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link href="#services" className="btn-secondary px-6 py-3 text-sm sm:text-base">
                  Explore Services
                </Link>
              </div>

              <ul className="mt-8 grid gap-3 border-t border-[#E2E8F0] pt-6 text-xs font-semibold text-[#092645] sm:grid-cols-3 sm:text-sm">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-[#F58220]" aria-hidden="true" />
                  <span>Multi-Form 16 Parsing</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-[#F58220]" aria-hidden="true" />
                  <span>Sec 115BAC &amp; Old Slabs</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-[#F58220]" aria-hidden="true" />
                  <span>PayU Verified Checkout</span>
                </li>
              </ul>
            </div>

            {/* Right Side: Institutional Product Frame */}
            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-[0_18px_42px_-16px_rgba(9,38,69,0.16)]">
                {/* Browser / App Frame Header */}
                <div className="flex items-center justify-between gap-3 border-b border-[#153B60] bg-[#092645] px-5 py-3.5 text-white">
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-7 place-items-center rounded-md bg-[#F58220] text-[#092645]">
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-heading text-xs font-bold tracking-wide sm:text-sm">
                        {BRAND_NAME} Tax Workspace
                      </p>
                      <p className="text-[11px] text-slate-300">Assessment Year 2026–27 · ITR-1 Sahaj</p>
                    </div>
                  </div>
                  <span className="rounded border border-white/15 bg-[#153B60] px-2.5 py-1 text-[11px] font-semibold text-slate-200">
                    Sample Preview
                  </span>
                </div>

                <div className="space-y-4 p-5 sm:p-6">
                  {/* Connected 4-Stage Pipeline Bar */}
                  <div className="grid grid-cols-2 divide-x divide-y divide-[#E2E8F0] overflow-hidden rounded-lg border border-[#E2E8F0] text-center text-[11px] font-semibold sm:grid-cols-4 sm:divide-y-0">
                    {[
                      { label: '1. Form 16', state: 'done' },
                      { label: '2. Review', state: 'done' },
                      { label: '3. Compare', state: 'active' },
                      { label: '4. File ITR', state: 'pending' },
                    ].map((s) => (
                      <div
                        key={s.label}
                        className={
                          s.state === 'active'
                            ? 'border-b-2 border-b-[#F58220] bg-[#FFF2E6]/70 py-2 text-[#092645]'
                            : s.state === 'done'
                            ? 'bg-[#F5F7FA] py-2 text-[#092645]'
                            : 'bg-white py-2 text-[#64748B]'
                        }
                      >
                        {s.label}
                      </div>
                    ))}
                  </div>

                  {/* Extracted Summary Ledger */}
                  <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F5F7FA]">
                    <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] bg-white px-4 py-2.5">
                      <span className="text-xs font-bold text-[#092645]">Document Processing Summary</span>
                      <span className="badge badge-success">Form 16 Parsed</span>
                    </div>
                    <div className="grid grid-cols-3 divide-x divide-[#E2E8F0]">
                      <div className="p-3">
                        <span className="block text-[11px] text-[#64748B]">Gross Salary</span>
                        <span className="mt-0.5 block font-heading text-xs font-extrabold text-[#092645] tabular-nums sm:text-sm">
                          ₹14,50,000
                        </span>
                      </div>
                      <div className="p-3">
                        <span className="block text-[11px] text-[#64748B]">Sec 80C</span>
                        <span className="mt-0.5 block font-heading text-xs font-extrabold text-[#092645] tabular-nums sm:text-sm">
                          ₹1,50,000
                        </span>
                      </div>
                      <div className="p-3">
                        <span className="block text-[11px] text-[#64748B]">TDS Credit</span>
                        <span className="mt-0.5 block font-heading text-xs font-extrabold text-[#092645] tabular-nums sm:text-sm">
                          ₹92,000
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Side-by-Side Regime Visual Comparison */}
                  <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                        Regime Tax Comparison
                      </span>
                      <span className="rounded bg-[#FFF2E6] px-2 py-0.5 text-[11px] font-bold text-[#9A4A07]">
                        New Regime Saves ₹1,08,186
                      </span>
                    </div>

                    <div className="mt-3.5 space-y-3">
                      <div>
                        <div className="flex items-baseline justify-between text-xs">
                          <span className="font-bold text-[#092645]">New Regime (Sec 115BAC)</span>
                          <span className="font-heading text-base font-extrabold text-[#092645] tabular-nums">₹92,586</span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded bg-[#E2E8F0]">
                          <div className="h-full w-[46%] rounded bg-[#F58220]" />
                        </div>
                        <p className="mt-1 text-[11px] text-[#64748B]">₹75k std. deduction + updated slabs + 4% cess</p>
                      </div>

                      <div>
                        <div className="flex items-baseline justify-between text-xs">
                          <span className="font-semibold text-[#475569]">Old Regime (With 80C)</span>
                          <span className="font-heading text-base font-bold text-[#475569] tabular-nums">₹2,00,772</span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded bg-[#E2E8F0]">
                          <div className="h-full w-full rounded bg-[#153B60]" />
                        </div>
                        <p className="mt-1 text-[11px] text-[#64748B]">₹50k std. deduction + ₹1,50,000 Sec 80C</p>
                      </div>
                    </div>
                  </div>

                  <p className="text-right text-[11px] text-[#64748B]">
                    Sample figures for preview. Run your own calculation in the{' '}
                    <Link href="/tax-calculator" className="font-semibold text-[#092645] underline">
                      Tax Estimator
                    </Link>
                    .
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* C. Trust & Credibility Unified Ledger Strip */}
        <section aria-labelledby="trust-title" className="border-b border-[#E2E8F0] bg-[#F5F7FA] py-8">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 id="trust-title" className="sr-only">
              Platform security and reliability standards
            </h2>
            <div className="grid divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(9,38,69,0.03)] sm:grid-cols-2 sm:divide-x lg:grid-cols-5 lg:divide-y-0">
              {trustPillars.map(({ icon: Icon, title, detail }) => (
                <div key={title} className="p-4 sm:p-5">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 shrink-0 text-[#F58220]" aria-hidden="true" />
                    <h3 className="font-heading text-xs font-bold text-[#092645] sm:text-sm">{title}</h3>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">{detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* D. Services Architectural Matrix */}
        <section id="services" aria-labelledby="services-title" className="scroll-mt-20 py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <span className="badge badge-navy">Services &amp; Capabilities</span>
                <h2 id="services-title" className="section-title mt-3 text-[#092645]">
                  Complete tax preparation and compliance tools
                </h2>
                <p className="mt-3 text-base text-[#475569]">
                  Every service connects directly to an active workflow, calculator, or specialist enquiry desk.
                </p>
              </div>
              <Link href="/pricing" className="btn-secondary shrink-0 self-start md:self-auto">
                <span>View Pricing &amp; Plans</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#E2E8F0] shadow-[0_1px_2px_rgba(9,38,69,0.04)] md:grid-cols-2 lg:grid-cols-3">
              {services.map(({ num, icon: Icon, title, description, href, action }) => (
                <Link
                  key={title}
                  href={href}
                  className="group flex flex-col justify-between border-t-2 border-t-transparent bg-white p-6 transition-all hover:border-t-[#F58220] hover:bg-[#F5F7FA]/45 sm:p-7"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs font-bold tracking-wider text-[#64748B]">{num}</span>
                      <Icon className="h-5 w-5 text-[#153B60] transition-colors group-hover:text-[#F58220]" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 font-heading text-lg font-bold text-[#092645]">{title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#475569]">{description}</p>
                  </div>
                  <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#092645] group-hover:underline">
                    <span>{action}</span>
                    <ArrowRight className="h-4 w-4 text-[#F58220] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </div>

            {/* Specialist Compliance Enquiries Strip */}
            <div className="mt-8 rounded-xl border border-[#153B60] bg-[#092645] p-5 text-white sm:p-6">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#153B60] text-[#F58220]">
                    <Mail className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h3 className="font-heading text-sm font-bold sm:text-base">
                    Need business, TDS, crypto, or CA practice enquiries?
                  </h3>
                </div>
                <ul className="flex flex-wrap gap-2">
                  {inquiryTopics.map((topic) => (
                    <li key={topic}>
                      <a
                        href={serviceInquiryHref(topic)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-[#F58220] hover:bg-[#153B60]"
                      >
                        <span>{topic}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#FFA654]" aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* E. How TAXVA Works — Connected Milestone Pipeline */}
        <section id="how-it-works" aria-labelledby="steps-title" className="scroll-mt-20 border-t border-[#E2E8F0] bg-[#F5F7FA] py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="badge badge-orange">Filing Journey</span>
              <h2 id="steps-title" className="section-title mt-3 text-[#092645]">
                How {BRAND_NAME} works in five clear steps
              </h2>
              <p className="mt-3 text-base text-[#475569]">
                Move from account setup to verified filing and acknowledgement without losing context.
              </p>
            </div>

            <div className="relative mt-10">
              <div className="absolute top-6 right-12 left-12 hidden h-px bg-[#CBD5E1] lg:block" aria-hidden="true" />
              <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
                {howItWorksSteps.map(({ step, icon: Icon, title, description, href }) => (
                  <li key={step} className="relative flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(9,38,69,0.03)]">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F5F7FA] px-2.5 py-1 font-mono text-[11px] font-bold text-[#092645]">
                          STEP {step}
                        </span>
                        <Icon className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
                      </div>
                      <h3 className="mt-4 font-heading text-base font-bold text-[#092645]">{title}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#475569] sm:text-sm">{description}</p>
                    </div>
                    <Link
                      href={href}
                      className="mt-4 inline-flex min-h-[36px] items-center gap-1 self-start text-xs font-semibold text-[#092645] hover:underline"
                    >
                      <span>Open step</span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#F58220]" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* F. Why Choose TAXVA (Editorial Comparison Table) */}
        <section aria-labelledby="why-title" className="py-16 lg:py-20">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:items-start lg:px-8">
            <div className="lg:col-span-5">
              <span className="badge badge-navy">Why {BRAND_NAME}</span>
              <h2 id="why-title" className="section-title mt-3 text-[#092645]">
                Designed like institutional finance software, not a form maze
              </h2>
              <p className="mt-4 text-base leading-relaxed text-[#475569]">
                Tax compliance fails when platforms hide calculation logic, accept ineligible returns, or force manual re-entry across forms. {BRAND_NAME} validates rules upfront and shows every deduction and slab line item clearly.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/tax-calculator" className="btn-navy">
                  Try Tax Estimator
                </Link>
                <Link href="/trust" className="btn-secondary">
                  Read Security &amp; Privacy
                </Link>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(9,38,69,0.04)] lg:col-span-7">
              <div className="hidden grid-cols-12 border-b border-[#E2E8F0] bg-[#F5F7FA] px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-[#475569] sm:grid">
                <div className="col-span-3">Capability</div>
                <div className="col-span-4">Manual Process</div>
                <div className="col-span-5 text-[#092645]">{BRAND_NAME} Platform</div>
              </div>
              <div className="divide-y divide-[#E2E8F0] text-sm">
                {editorialComparisons.map((row) => (
                  <div key={row.aspect} className="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-12 sm:items-center sm:gap-4">
                    <div className="font-heading font-bold text-[#092645] sm:col-span-3">{row.aspect}</div>
                    <div className="text-xs leading-relaxed text-[#64748B] sm:col-span-4">{row.legacy}</div>
                    <div className="flex items-start gap-2 text-xs font-semibold leading-relaxed text-[#092645] sm:col-span-5 sm:text-sm">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F58220]" aria-hidden="true" />
                      <span>{row.taxva}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* G. AI-Powered Filing Workbench */}
        <HomeShowcase />

        {/* H. Pricing Section */}
        <HomePricing />

        {/* Calculators Directory Strip */}
        <section id="calculators" aria-labelledby="calculators-title" className="scroll-mt-20 border-t border-[#E2E8F0] bg-[#F5F7FA] py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h2 id="calculators-title" className="font-heading text-2xl font-extrabold tracking-tight text-[#092645] sm:text-3xl">
                  Tax &amp; financial calculators
                </h2>
                <p className="mt-1.5 text-sm text-[#475569]">
                  Run exact statutory estimates immediately without signing in.
                </p>
              </div>
            </div>

            <div className="mt-6 divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(9,38,69,0.04)]">
              {calculators.map(({ tag, title, detail, href }) => (
                <Link
                  key={href}
                  href={href}
                  className="group flex flex-col justify-between gap-3 px-5 py-4 transition-colors hover:bg-[#F5F7FA] sm:flex-row sm:items-center sm:px-6"
                >
                  <div className="flex flex-wrap items-center gap-3 sm:gap-5">
                    <span className="inline-flex min-w-[92px] items-center justify-center rounded border border-[#E2E8F0] bg-[#F5F7FA] px-2.5 py-1 text-[11px] font-bold text-[#092645]">
                      {tag}
                    </span>
                    <div>
                      <h3 className="font-heading text-sm font-bold text-[#092645] sm:text-base">{title}</h3>
                      <p className="text-xs text-[#64748B] sm:text-sm">{detail}</p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold text-[#092645] group-hover:underline sm:text-sm">
                    <span>Calculate</span>
                    <ArrowRight className="h-4 w-4 text-[#F58220] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* I. FAQ Section */}
        <section id="faq" aria-labelledby="faq-title" className="scroll-mt-20 py-16 lg:py-20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <div className="text-center">
              <span className="badge badge-navy">Frequently Asked Questions</span>
              <h2 id="faq-title" className="section-title mt-3 text-[#092645]">
                Clarity on filing, regimes, and data handling
              </h2>
            </div>
            <div className="mt-8">
              <HomeFaq />
            </div>
          </div>
        </section>

        {/* J. Navy Final CTA Section */}
        <section aria-labelledby="final-cta-title" className="border-t border-[#153B60] bg-[#092645] bg-grid-navy py-14 text-white lg:py-16">
          <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
            <div className="max-w-2xl">
              <h2 id="final-cta-title" className="section-title">
                Ready to prepare your return with confidence?
              </h2>
              <p className="mt-3 text-base text-slate-300">
                Upload your Form 16, verify every figure, and compare your Old and New regime tax estimates for AY 2026–27.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <Link href="/upload" className="btn-primary px-6 py-3">
                <span>Start Filing Now</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/tax-calculator"
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-white/25 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                Estimate Tax Free
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
      <HomeChatbotIsland />
    </div>
  );
}
