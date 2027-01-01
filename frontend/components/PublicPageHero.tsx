import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';

export function PublicPageHero({
  badge,
  title,
  highlight,
  description,
  breadcrumbLabel,
  tone = 'navy',
  maxWidthClass = 'max-w-7xl',
  aside,
  actions,
}: {
  badge: string;
  title: string;
  highlight?: string;
  description: string;
  breadcrumbLabel: string;
  tone?: 'navy' | 'light';
  maxWidthClass?: string;
  aside?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const isNavy = tone === 'navy';

  return (
    <section
      className={cn(
        'relative overflow-hidden border-b border-[#E2E8F0]',
        isNavy ? 'bg-[#092645] bg-grid-navy text-white' : 'bg-[#F5F7FA] bg-grid-subtle text-[#092645]',
      )}
    >
      <div className={cn('mx-auto px-4 py-10 sm:px-6 sm:py-14 lg:px-8', maxWidthClass)}>
        <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs font-medium">
          <Link
            href="/"
            className={cn(
              'transition-colors hover:underline',
              isNavy ? 'text-slate-300 hover:text-white' : 'text-[#64748B] hover:text-[#092645]',
            )}
          >
            Home
          </Link>
          <ChevronRight className={cn('h-3.5 w-3.5', isNavy ? 'text-slate-400' : 'text-[#94A3B8]')} aria-hidden="true" />
          <span className={cn('font-semibold', isNavy ? 'text-[#FFA654]' : 'text-[#092645]')}>
            {breadcrumbLabel}
          </span>
        </nav>

        <div className={cn('grid items-center gap-8', aside ? 'lg:grid-cols-12 lg:gap-12' : 'grid-cols-1')}>
          <div className={aside ? 'lg:col-span-7' : 'max-w-3xl'}>
            <Badge variant={isNavy ? 'orange' : 'navy'}>{badge}</Badge>
            <h1 className="hero-title mt-3.5">
              {title}{' '}
              {highlight && (
                <span className={isNavy ? 'text-[#FFA654]' : 'text-[#153B60]'}>{highlight}</span>
              )}
            </h1>
            <p
              className={cn(
                'mt-3.5 max-w-2xl text-sm leading-relaxed sm:text-base',
                isNavy ? 'text-slate-300' : 'text-[#475569]',
              )}
            >
              {description}
            </p>
            {actions && <div className="mt-6 flex flex-wrap items-center gap-3">{actions}</div>}
          </div>

          {aside && <div className="lg:col-span-5">{aside}</div>}
        </div>
      </div>
    </section>
  );
}
