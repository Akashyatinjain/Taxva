import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Shield, Target, Users, Zap } from 'lucide-react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { PublicPageHero } from '@/components/PublicPageHero';
import { BRAND_NAME, COMPANY_NAME } from '@/lib/brand';

export const metadata: Metadata = { title: `About ${BRAND_NAME}` };

const items = [
  {
    num: '01',
    icon: Target,
    title: 'Our Focus',
    description:
      'Make it simpler to gather Form 16 documents, verify figures line by line, and compare tax estimates transparently.',
  },
  {
    num: '02',
    icon: Users,
    title: 'Who Operates TAXVA',
    description: `${BRAND_NAME} is developed and operated by ${COMPANY_NAME} for individual taxpayers and compliance workflows in India.`,
  },
  {
    num: '03',
    icon: Zap,
    title: 'Available Today',
    description:
      'Import Form 16 PDFs, compare Old vs New regimes for AY 2026–27 and AY 2025–26, run calculators, and explore our sample GST workspace.',
    href: '/#services',
    action: 'Explore Services',
  },
  {
    num: '04',
    icon: Shield,
    title: 'Account & Document Privacy',
    description:
      'Review how your account session, Form 16 extraction, PayU payments, and AI assistant queries are processed.',
    href: '/trust',
    action: 'Security & Privacy',
  },
];

export default function AboutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#092645]">
      <PublicHeader />
      <main className="flex-1">
        <PublicPageHero
          badge="Company Overview"
          title={`About ${BRAND_NAME}`}
          description="We build structured tax preparation and compliance software for individuals and businesses in India."
          breadcrumbLabel="About"
          maxWidthClass="max-w-6xl"
        />

        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-px overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#E2E8F0] shadow-[0_1px_2px_rgba(9,38,69,0.04)] sm:grid-cols-2">
            {items.map(({ num, icon: Icon, title, description, href, action }) => (
              <section key={title} className="flex flex-col justify-between bg-white p-6 sm:p-8">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold tracking-wider text-[#64748B]">{num}</span>
                    <Icon className="h-5 w-5 text-[#F58220]" aria-hidden="true" />
                  </div>
                  <h2 className="mt-4 font-heading text-xl font-bold text-[#092645]">{title}</h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">{description}</p>
                </div>
                {href && action && (
                  <Link
                    href={href}
                    className="mt-6 inline-flex min-h-[38px] items-center gap-1.5 self-start text-sm font-semibold text-[#092645] underline-offset-4 hover:underline"
                  >
                    <span>{action}</span>
                    <ArrowRight className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
                  </Link>
                )}
              </section>
            ))}
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
