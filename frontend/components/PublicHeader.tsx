'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowRight,
  Calculator,
  ChevronDown,
  FileText,
  Layers,
  Menu,
  Scale,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { cn } from '@/lib/utils';

const serviceItems = [
  {
    icon: FileText,
    title: 'Income Tax Return Filing',
    description: 'Import Form 16 PDFs and prepare your ITR-1 draft',
    href: '/upload',
  },
  {
    icon: Scale,
    title: 'Regime Comparison & Estimator',
    description: 'Compare Old vs New regime tax for AY 2026–27',
    href: '/tax-calculator',
  },
  {
    icon: TrendingUp,
    title: 'Capital Gains & Specialist Filing',
    description: 'Request quotes for ITR-2, shares, mutual funds, or F&O',
    href: '/pricing#plan-1',
  },
  {
    icon: UserCheck,
    title: 'Expert CA Assistance',
    description: 'Guided filing or live 30-minute specialist sessions',
    href: '/pricing',
  },
  {
    icon: Layers,
    title: 'GST Workspace Preview',
    description: 'Explore GSTR-1, GSTR-2B reconciliation & GSTR-3B',
    href: '/gst-filing',
  },
  {
    icon: Calculator,
    title: 'Tax & Financial Calculators',
    description: 'Advance tax, HRA, NPS & SIP planning calculators',
    href: '/#calculators',
  },
];

const primaryLinks = [
  { label: 'How It Works', href: '/#how-it-works' },
  { label: 'Calculators', href: '/#calculators' },
  { label: 'GST Workspace', href: '/gst-filing' },
  { label: 'Pricing', href: '/pricing' },
];

export function PublicHeader() {
  const pathname = usePathname();
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const [servicesPath, setServicesPath] = useState<string | null>(null);
  const [mobileServicesOpen, setMobileServicesOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const menuOpen = menuPath === pathname;
  const servicesOpen = servicesPath === pathname;
  const setMenuOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const val = typeof next === 'function' ? next(menuOpen) : next;
    setMenuPath(val ? pathname : null);
  };
  const setServicesOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const val = typeof next === 'function' ? next(servicesOpen) : next;
    setServicesPath(val ? pathname : null);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [menuOpen]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setServicesPath(null);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setServicesPath(null);
        if (menuOpen) {
          setMenuPath(null);
          menuButtonRef.current?.focus();
        }
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-xs">
      {/* Slim Top Compliance Utility Bar */}
      <div className="hidden border-b border-[#153B60] bg-[#092645] text-[11px] text-slate-200 lg:block">
        <div className="mx-auto flex h-8 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-[#F58220]" aria-hidden="true" />
            <span>Assessment Year 2026–27 (FY 2025–26) · Form 16 Extraction, Regime Comparison &amp; PayU Checkout</span>
          </div>
          <div className="flex items-center gap-4 text-slate-300">
            <Link href="/trust" className="transition-colors hover:text-white">
              Security &amp; Privacy
            </Link>
            <span className="text-white/20" aria-hidden="true">|</span>
            <Link href="/contact" className="transition-colors hover:text-white">
              Support
            </Link>
          </div>
        </div>
      </div>

      {/* Main Header Row */}
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:h-[68px] sm:gap-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-5 xl:gap-8">
          <Logo size="md" />

          <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
            {/* Services Dropdown */}
            <div ref={dropdownRef} className="relative">
              <button
                type="button"
                aria-expanded={servicesOpen}
                aria-controls="desktop-services-menu"
                onClick={() => setServicesOpen((prev) => !prev)}
                className={cn(
                  'inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors',
                  servicesOpen
                    ? 'bg-[#FFF2E6] text-[#092645]'
                    : 'text-[#475569] hover:bg-[#F5F7FA] hover:text-[#092645]',
                )}
              >
                <span>Services</span>
                <ChevronDown
                  className={cn('h-4 w-4 transition-transform duration-150', servicesOpen && 'rotate-180')}
                  aria-hidden="true"
                />
              </button>

              {servicesOpen && (
                <div
                  id="desktop-services-menu"
                  className="absolute top-full left-0 z-50 mt-2.5 grid w-[660px] grid-cols-12 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_16px_40px_-12px_rgba(9,38,69,0.16)]"
                >
                  <div className="col-span-8 grid grid-cols-2 gap-1 p-3">
                    {serviceItems.map(({ icon: Icon, title, description, href }) => (
                      <Link
                        key={title}
                        href={href}
                        onClick={() => setServicesOpen(false)}
                        className="group flex items-start gap-3 rounded-lg p-2.5 transition-colors hover:bg-[#F5F7FA]"
                      >
                        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md border border-[#E2E8F0] bg-white text-[#092645] transition-colors group-hover:border-[#F58220]/40 group-hover:bg-[#FFF2E6]">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-bold text-[#092645]">{title}</span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-[#64748B]">{description}</span>
                        </span>
                      </Link>
                    ))}
                  </div>

                  <div className="col-span-4 flex flex-col justify-between border-l border-[#E2E8F0] bg-[#F5F7FA] p-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#9A4A07]">
                        Quick Start
                      </p>
                      <p className="mt-1 font-heading text-sm font-bold text-[#092645]">
                        Compare Regimes in 30s
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                        Test AY 2026–27 Old vs Sec 115BAC New slabs before uploading documents.
                      </p>
                    </div>
                    <div className="mt-4 space-y-2">
                      <Link
                        href="/tax-calculator"
                        onClick={() => setServicesOpen(false)}
                        className="btn-navy min-h-[38px] w-full text-xs"
                      >
                        Open Tax Estimator
                      </Link>
                      <Link
                        href="/upload"
                        onClick={() => setServicesOpen(false)}
                        className="inline-flex min-h-[36px] w-full items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#092645] hover:bg-white/70"
                      >
                        <span>Start Return</span>
                        <ArrowRight className="h-3.5 w-3.5 text-[#F58220]" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {primaryLinks.map(({ label, href }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative inline-flex min-h-[40px] items-center rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors',
                    active
                      ? 'bg-[#FFF2E6]/70 text-[#092645]'
                      : 'text-[#475569] hover:bg-[#F5F7FA] hover:text-[#092645]',
                  )}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            href="/login"
            className="inline-flex min-h-[40px] items-center rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap text-[#092645] transition-colors hover:bg-[#F5F7FA] sm:px-3.5"
          >
            Log in
          </Link>
          <Link
            href="/upload"
            className="hidden min-h-[42px] items-center gap-2 rounded-lg bg-[#F58220] px-4 py-2 text-sm font-bold whitespace-nowrap text-[#092645] shadow-xs transition-colors hover:bg-[#DE7012] lg:inline-flex"
          >
            <span>Start Filing</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <button
            ref={menuButtonRef}
            type="button"
            className="grid size-11 cursor-pointer place-items-center rounded-lg border border-[#E2E8F0] text-[#092645] transition-colors hover:bg-[#F5F7FA] lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="public-mobile-menu"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {menuOpen && (
        <div
          className="fixed inset-x-0 top-16 bottom-0 z-30 bg-[#092645]/40 backdrop-blur-[1px] sm:top-[68px] lg:hidden"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}
      <nav
        id="public-mobile-menu"
        aria-label="Mobile navigation"
        className={cn(
          'relative z-40 max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-[#E2E8F0] bg-white px-4 py-4 shadow-lg sm:max-h-[calc(100dvh-4.25rem)] lg:hidden',
          menuOpen ? 'block' : 'hidden',
        )}
      >
        <div className="space-y-1">
          <button
            type="button"
            aria-expanded={mobileServicesOpen}
            onClick={() => setMobileServicesOpen((prev) => !prev)}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm font-semibold text-[#092645] hover:bg-[#F5F7FA]"
          >
            <span>Services</span>
            <ChevronDown
              className={cn('h-4 w-4 transition-transform', mobileServicesOpen && 'rotate-180')}
              aria-hidden="true"
            />
          </button>
          {mobileServicesOpen && (
            <div className="ml-3 space-y-1 border-l border-[#E2E8F0] pl-3">
              {serviceItems.map(({ title, href }) => (
                <Link
                  key={title}
                  href={href}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-[40px] items-center rounded-lg px-2.5 py-1.5 text-sm font-medium text-[#475569] hover:bg-[#F5F7FA] hover:text-[#092645]"
                >
                  {title}
                </Link>
              ))}
            </div>
          )}

          {primaryLinks.map(({ label, href }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setMenuOpen(false)}
              className={cn(
                'flex min-h-[44px] items-center rounded-lg px-3 py-2 text-sm font-semibold',
                pathname === href ? 'bg-[#FFF2E6] text-[#092645]' : 'text-[#475569] hover:bg-[#F5F7FA] hover:text-[#092645]',
              )}
            >
              {label}
            </Link>
          ))}
        </div>

        <div className="mt-4 grid gap-2 border-t border-[#E2E8F0] pt-4 sm:grid-cols-2">
          <Link href="/login" onClick={() => setMenuOpen(false)} className="btn-secondary w-full">
            Log in
          </Link>
          <Link href="/upload" onClick={() => setMenuOpen(false)} className="btn-primary w-full">
            <span>Start Filing</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </nav>
    </header>
  );
}
