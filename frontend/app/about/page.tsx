import type { Metadata } from 'next';
import Link from 'next/link';
import { Shield, Target, Users, Zap } from 'lucide-react';
import { PublicFooter } from '@/components/PublicFooter';
import { PublicHeader } from '@/components/PublicHeader';
import { Badge, Card } from '@/components/ui';
import { BRAND_NAME, COMPANY_NAME } from '@/lib/brand';

export const metadata: Metadata = { title: `About ${BRAND_NAME}` };

const items = [
  {
    icon: Target,
    title: 'Our Focus',
    description:
      'Make it simpler to gather Form 16 documents, verify figures line by line, and compare tax estimates transparently.',
  },
  {
    icon: Users,
    title: 'Who Operates TAXVA',
    description: `${BRAND_NAME} is developed and operated by ${COMPANY_NAME} for individual taxpayers and compliance workflows in India.`,
  },
  {
    icon: Zap,
    title: 'Available Today',
    description:
      'Import Form 16 PDFs, compare Old vs New regimes for AY 2026–27 and AY 2025–26, run calculators, and explore our sample GST workspace.',
    href: '/#services',
    action: 'Explore Services',
  },
  {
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
        <section className="border-b border-[#E2E8F0] bg-[#092645] py-12 text-white sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <Badge variant="orange">Company Overview</Badge>
            <h1 className="mt-3 font-heading text-3xl font-extrabold tracking-tight sm:text-5xl">About {BRAND_NAME}</h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              We build structured tax preparation and compliance software for individuals and businesses in India.
            </p>
          </div>
        </section>

        <div className="mx-auto grid max-w-6xl gap-5 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:px-8">
          {items.map(({ icon: Icon, title, description, href, action }) => (
            <Card key={title} className="p-6">
              <span className="grid size-10 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 font-heading text-xl font-bold text-[#092645]">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">{description}</p>
              {href && action && (
                <Link href={href} className="mt-4 inline-flex text-sm font-semibold text-[#092645] underline-offset-4 hover:underline">
                  {action}
                </Link>
              )}
            </Card>
          ))}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
