import Link from 'next/link';
import { Mail, ShieldCheck } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { BRAND_NAME, BRAND_TAGLINE_HI, COMPANY_NAME } from '@/lib/brand';
import { SUPPORT_EMAIL } from '@/lib/marketing';

const serviceLinks = [
  { label: 'Income Tax Preparation', href: '/upload' },
  { label: 'Regime Comparison', href: '/tax-calculator' },
  { label: 'GST Workspace Preview', href: '/gst-filing' },
  { label: 'Filing Plans & Pricing', href: '/pricing' },
];

const calculatorLinks = [
  { label: 'Income Tax Calculator', href: '/tax-calculator' },
  { label: 'Advance Tax Calculator', href: '/advance-tax-calculator' },
  { label: 'HRA Exemption Calculator', href: '/hra-calculator' },
  { label: 'NPS Calculator', href: '/nps-calculator' },
  { label: 'SIP Calculator', href: '/sip-calculator' },
];

const companyLinks = [
  { label: `About ${BRAND_NAME}`, href: '/about' },
  { label: 'Security & Privacy', href: '/trust' },
  { label: 'Contact Support', href: '/contact' },
  { label: 'Careers', href: '/careers' },
];

const legalLinks = [
  { label: 'Privacy Policy', href: '/privacy' },
  { label: 'Terms & Conditions', href: '/terms' },
];

export function PublicFooter() {
  return (
    <footer className="mt-auto border-t border-[#E2E8F0] bg-[#F5F7FA] text-[#092645]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-4">
            <Logo size="md" />
            <p className="font-hindi mt-3 text-sm font-semibold text-[#092645]">
              {BRAND_TAGLINE_HI}
            </p>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#475569]">
              Guided income tax preparation, Form 16 extraction, and regime comparison operated by{' '}
              <span className="font-semibold text-[#092645]">{COMPANY_NAME}</span>.
            </p>
            <div className="mt-5 space-y-2 text-sm text-[#475569]">
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="inline-flex min-h-[38px] items-center gap-2 font-medium break-all text-[#092645] hover:underline"
              >
                <Mail className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
                {SUPPORT_EMAIL}
              </a>
              <p className="flex items-center gap-2 text-xs text-[#475569]">
                <ShieldCheck className="h-4 w-4 text-[#092645]" aria-hidden="true" />
                <span>Keep PAN, OTPs, and documents out of email.</span>
              </p>
            </div>
          </div>

          {/* Navigation Columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-8">
            <div>
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-[#092645]">
                Services
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                {serviceLinks.map(({ label, href }) => (
                  <li key={href}>
                    <Link href={href} className="text-[#475569] transition-colors hover:text-[#092645] hover:underline">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-[#092645]">
                Calculators
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                {calculatorLinks.map(({ label, href }) => (
                  <li key={href}>
                    <Link href={href} className="text-[#475569] transition-colors hover:text-[#092645] hover:underline">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-[#092645]">
                Company &amp; Legal
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                {companyLinks.map(({ label, href }) => (
                  <li key={href}>
                    <Link href={href} className="text-[#475569] transition-colors hover:text-[#092645] hover:underline">
                      {label}
                    </Link>
                  </li>
                ))}
                {legalLinks.map(({ label, href }) => (
                  <li key={href}>
                    <Link href={href} className="text-[#475569] transition-colors hover:text-[#092645] hover:underline">
                      {label}
                    </Link>
                  </li>
                ))}
                <li>
                  <a
                    href="mailto:enterprise@nextax.in"
                    className="text-[#475569] transition-colors hover:text-[#092645] hover:underline"
                  >
                    Enterprise Enquiries
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col justify-between gap-4 border-t border-[#E2E8F0] pt-6 text-xs text-[#475569] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} {COMPANY_NAME}. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/privacy" className="hover:text-[#092645] hover:underline">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[#092645] hover:underline">
              Terms &amp; Conditions
            </Link>
            <Link href="/trust" className="hover:text-[#092645] hover:underline">
              Security Disclosures
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
