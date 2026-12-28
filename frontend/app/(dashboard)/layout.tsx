'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  AlertCircle,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Download,
  FileJson,
  FileText,
  KeyRound,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
  ShieldCheck,
  Sparkles,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import {
  clearAuthSession,
  clearDraftStorage,
  extractApiError,
  fetchAuthEndpoint,
  getApiBaseUrl,
  getAuthToken,
  updateStoredAccessToken,
} from '@/lib/auth-client';
import { DashboardNameContext } from '@/lib/dashboard-profile';
import { SUPPORTED_ASSESSMENT_YEARS, useSelectedAssessmentYear } from '@/lib/assessmentYear';
import { useStorageItem, writeClientStorage } from '@/lib/format';
import { cachedPrivateJsonFetch } from '@/lib/request-cache';
import { notifyWorkflowUpdated, useWorkflowState } from '@/lib/workflow';
import { Alert, Button, Dialog, FormField, Input } from '@/components/ui';
import { cn } from '@/lib/utils';

const navGroups = [
  {
    label: 'Overview',
    items: [{ name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'ITR Filing Steps',
    items: [
      { name: '1. Verify PAN', href: '/verify-pan', icon: UserCheck },
      { name: '2. Upload Form 16', href: '/upload', icon: Upload },
      { name: '3. Review Return', href: '/review', icon: FileText },
      { name: '4. Compare Regimes', href: '/compare', icon: Scale },
      { name: '5. Checkout & Plan', href: '/select-plan', icon: CreditCard },
      { name: '6. File & Export', href: '/export', icon: Download },
    ],
  },
  {
    label: 'Tools & Assistance',
    items: [
      { name: 'Tax Optimizer', href: '/optimizer', icon: Lightbulb },
      { name: 'AIS Preview', href: '/ais', icon: FileJson },
      { name: 'Refund Status', href: '/refund', icon: Activity },
      { name: 'AI Tax Studio', href: '/chat', icon: MessageSquare, badge: 'AI' },
    ],
  },
];

const routeTitles: Record<string, string> = {
  dashboard: 'Dashboard',
  'verify-pan': 'PAN & Prefill',
  upload: 'Upload Documents',
  review: 'Review Return',
  compare: 'Regime Comparison',
  'select-plan': 'Plan & Checkout',
  export: 'File & Export ITR',
  optimizer: 'Tax Optimizer',
  ais: 'AIS JSON Preview',
  refund: 'Refund Status',
  chat: 'AI Tax Studio',
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null);
  const mobileOpen = mobileOpenPath === pathname;
  const setMobileOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const val = typeof next === 'function' ? next(mobileOpen) : next;
    setMobileOpenPath(val ? pathname : null);
  };
  const [collapsed, setCollapsed] = useState(false);
  const [selectedAy, setSelectedAy] = useSelectedAssessmentYear();
  const storedAcctName = useStorageItem('account_name');
  const storedTaxpayerName = useStorageItem('verified_name', 'Taxpayer');
  const storedAccountName = storedAcctName || storedTaxpayerName || 'Taxpayer';
  const storedEmail = useStorageItem('user_email');
  const storedPan = useStorageItem('verified_pan');
  const [apiName, setApiName] = useState<string | null>(null);
  const [apiEmail, setApiEmail] = useState<string | null>(null);
  const [apiRole, setApiRole] = useState<string>('user');
  const [apiProvider, setApiProvider] = useState<string>('email');
  const [apiPan, setApiPan] = useState<string | null>(null);

  const [securityOpen, setSecurityOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  const { workflow, refresh: refreshWorkflow } = useWorkflowState(selectedAy);

  const accountName = apiName ?? storedAccountName;
  const userName = storedTaxpayerName || accountName;
  const userEmail = apiEmail ?? storedEmail;
  const userPan = workflow?.pan || apiPan || storedPan;

  const [filingMenuPath, setFilingMenuPath] = useState<string | null>(null);
  const [notifPath, setNotifPath] = useState<string | null>(null);
  const [userMenuPath, setUserMenuPath] = useState<string | null>(null);
  const filingMenuOpen = filingMenuPath === pathname;
  const notifOpen = notifPath === pathname;
  const userMenuOpen = userMenuPath === pathname;
  const setFilingMenuOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const val = typeof next === 'function' ? next(filingMenuOpen) : next;
    setFilingMenuPath(val ? pathname : null);
  };
  const setNotifOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const val = typeof next === 'function' ? next(notifOpen) : next;
    setNotifPath(val ? pathname : null);
  };
  const setUserMenuOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const val = typeof next === 'function' ? next(userMenuOpen) : next;
    setUserMenuPath(val ? pathname : null);
  };

  const headerMenusRef = useRef<HTMLDivElement>(null);

  const pageSegment = pathname.split('/').filter(Boolean).pop() || 'dashboard';
  const currentTitle = routeTitles[pageSegment] || 'Workspace';
  const userInitials = accountName === 'Taxpayer' ? 'TP' : accountName.slice(0, 2).toUpperCase();

  useEffect(() => {
    const token = getAuthToken();
    const redirectToLogin = (expired = false) => {
      const qs = new URLSearchParams({ redirect: pathname });
      if (expired) qs.set('expired', 'true');
      router.push(`/login?${qs.toString()}`);
    };
    if (!token) {
      redirectToLogin();
      return;
    }

    const controller = new AbortController();

    fetchAuthEndpoint('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          if (controller.signal.aborted || getAuthToken() !== token) return;
          const resolvedName = data.full_name || data.email?.split('@')[0] || 'Taxpayer';
          setApiName(resolvedName);
          if (data.role) setApiRole(String(data.role));
          if (data.auth_provider) setApiProvider(String(data.auth_provider));
          if (data.full_name) writeClientStorage('account_name', data.full_name);
          if (data.email) {
            setApiEmail(data.email);
            writeClientStorage('user_email', data.email);
          }
        } else if ((res.status === 401 || res.status === 403) && !controller.signal.aborted && getAuthToken() === token) {
          clearAuthSession();
          redirectToLogin(true);
        }
      })
      .catch(() => {});

    cachedPrivateJsonFetch<{ pan?: string | null }>(`${getApiBaseUrl()}/api/profile`, token, {
      ttlMs: 12_000,
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted && data?.pan) {
          setApiPan(data.pan);
          writeClientStorage('verified_pan', data.pan);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [pathname, router, selectedAy]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  useEffect(() => {
    const closeAll = () => {
      setFilingMenuPath(null);
      setNotifPath(null);
      setUserMenuPath(null);
    };
    const onOutside = (e: MouseEvent) => {
      if (headerMenusRef.current && !headerMenusRef.current.contains(e.target as Node)) {
        closeAll();
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeAll();
        setMobileOpenPath(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEscape);
    };
  }, []);

  const handleLogout = async () => {
    const token = getAuthToken();
    if (token) {
      await fetchAuthEndpoint('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    clearAuthSession();
    router.push('/login');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }

    const token = getAuthToken();
    if (!token) {
      setPwError('Your session has expired. Please log in again.');
      return;
    }

    setPwLoading(true);
    try {
      const res = await fetchAuthEndpoint('/api/auth/change-password', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        setPwError(extractApiError(payload, res.status, 'Unable to update password.'));
        return;
      }
      if (payload?.access_token) {
        updateStoredAccessToken(payload.access_token);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess(payload?.message || 'Password updated and other active sessions signed out.');
    } catch {
      setPwError('Network error while updating password. Please try again.');
    } finally {
      setPwLoading(false);
    }
  };

  const handleResetDraft = async () => {
    const token = getAuthToken();
    if (token) {
      await fetch(`${getApiBaseUrl()}/api/profile/reset-draft`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    clearDraftStorage();
    setApiPan(null);
    notifyWorkflowUpdated();
    refreshWorkflow();
    setFilingMenuOpen(false);
  };

  const notifications = [
    {
      id: 'ay',
      title: `Assessment Year ${selectedAy}`,
      detail:
        workflow?.filing_status === 'verified'
          ? 'Your return status is e-verified.'
          : workflow?.filing_status === 'everify_pending'
          ? 'Return submitted. Complete Aadhaar OTP e-verification within 30 days.'
          : workflow?.computation_stale
          ? 'Income or deduction figures changed. Revisit Compare Regimes to refresh tax numbers.'
          : userPan
          ? `PAN ${userPan} linked (${workflow?.pan_verification_status?.replace(/_/g, ' ') || 'saved'}).`
          : 'Verify PAN or upload Form 16 PDFs to populate your draft.',
      href:
        workflow?.filing_status === 'everify_pending'
          ? '/export'
          : workflow?.computation_stale
          ? '/compare'
          : userPan
          ? '/review'
          : '/verify-pan',
    },
    ...(workflow?.blockers?.slice(0, 2).map((b, idx) => ({
      id: `blocker-${idx}`,
      title: 'Action required before filing',
      detail: b,
      href:
        !workflow.pan_verified && !workflow.pan
          ? '/verify-pan'
          : !workflow.review_confirmed
          ? '/review'
          : !workflow.selected_regime
          ? '/compare'
          : !workflow.payment_verified
          ? '/select-plan'
          : '/export',
    })) || []),
  ];

  const renderSidebarNav = (isMobile: boolean) => (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-[#E2E8F0] px-4',
          collapsed && !isMobile ? 'justify-center' : 'justify-between',
        )}
      >
        {(!collapsed || isMobile) && <Logo size="sm" href="/dashboard" />}
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation drawer"
            className="grid size-10 cursor-pointer place-items-center rounded-lg text-[#475569] hover:bg-[#F5F7FA] hover:text-[#092645]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="grid size-9 cursor-pointer place-items-center rounded-lg text-[#475569] transition-colors hover:bg-[#F5F7FA] hover:text-[#092645]"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" aria-hidden="true" /> : <PanelLeftClose className="h-4 w-4" aria-hidden="true" />}
          </button>
        )}
      </div>

      <nav aria-label="Workspace navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.label}>
            {(!collapsed || isMobile) && (
              <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                {group.label}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <li key={item.name}>
                    <Link
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      title={collapsed && !isMobile ? item.name : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'relative flex min-h-[42px] items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                        collapsed && !isMobile && 'justify-center px-2',
                        isActive
                          ? 'bg-[#FFF2E6] font-semibold text-[#092645] ring-1 ring-[#F58220]/35'
                          : 'font-medium text-[#475569] hover:bg-[#F5F7FA] hover:text-[#092645]',
                      )}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute top-2 bottom-2 left-0 w-1 rounded-r bg-[#F58220]"
                        />
                      )}
                      <Icon
                        className={cn('h-4 w-4 shrink-0', isActive ? 'text-[#9A4A07]' : 'text-[#64748B]')}
                        aria-hidden="true"
                      />
                      {(!collapsed || isMobile) && (() => {
                        const wfStep = workflow?.steps?.find((s) => s.href === item.href);
                        return (
                          <>
                            <span className="flex-1 truncate">{item.name}</span>
                            {wfStep?.needs_attention ? (
                              <span
                                title={wfStep.summary || 'Requires review'}
                                className="grid size-5 place-items-center rounded-full bg-[#FFF2E6] text-[#F58220]"
                              >
                                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              </span>
                            ) : wfStep?.completed ? (
                              <span
                                title={wfStep.summary || 'Completed'}
                                className="grid size-5 place-items-center rounded-full bg-[#DCFCE7] text-[#15803D]"
                              >
                                <Check className="h-3 w-3" aria-hidden="true" />
                              </span>
                            ) : (
                              'badge' in item &&
                              item.badge && (
                                <span className="rounded bg-[#092645] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  {item.badge}
                                </span>
                              )
                            )}
                          </>
                        );
                      })()}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Account Footer + Mobile Assessment Year Switcher */}
      <div className="shrink-0 space-y-2.5 border-t border-[#E2E8F0] p-3">
        {isMobile && (
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-3 py-2">
            <label htmlFor="mobile-ay-select" className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              Assessment Year
            </label>
            <select
              id="mobile-ay-select"
              value={selectedAy}
              onChange={(e) => {
                setSelectedAy(e.target.value);
                notifyWorkflowUpdated();
              }}
              className="mt-1 h-9 w-full cursor-pointer rounded-md border border-[#E2E8F0] bg-white px-2 text-xs font-bold text-[#092645] outline-none focus:border-[#092645]"
            >
              {SUPPORTED_ASSESSMENT_YEARS.map((ayOption) => (
                <option key={ayOption} value={ayOption}>
                  AY {ayOption}
                </option>
              ))}
            </select>
          </div>
        )}
        <div
          className={cn(
            'flex items-center gap-3 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-2.5',
            collapsed && !isMobile && 'justify-center p-2',
          )}
        >
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#092645] text-xs font-bold text-white">
            {userInitials}
          </div>
          {(!collapsed || isMobile) && (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-[#092645]">{userName}</p>
                <p className="truncate text-[11px] text-[#64748B]">AY {selectedAy}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Log out"
                title="Log out"
                className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-[#64748B] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F5F7FA] text-[#092645]">
      {/* Desktop Persistent Collapsible Sidebar */}
      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 border-r border-[#E2E8F0] bg-white transition-[width] duration-200 lg:block',
          collapsed ? 'w-[76px]' : 'w-64',
        )}
      >
        {renderSidebarNav(false)}
      </aside>

      {/* Mobile Drawer Backdrop & Panel */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#092645]/50 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-[#E2E8F0] bg-white shadow-2xl">
            {renderSidebarNav(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Workspace Header */}
        <header
          ref={headerMenusRef}
          className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-[#E2E8F0] bg-white px-3 sm:gap-3 sm:px-6 lg:px-8"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg border border-[#E2E8F0] text-[#092645] hover:bg-[#F5F7FA] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="min-w-0 lg:hidden">
              <Logo size="sm" href="/dashboard" />
            </div>

            {/* Breadcrumb / Page Title on Wide Desktop */}
            <div className="hidden min-w-0 items-center gap-2 text-sm xl:flex">
              <Link href="/dashboard" className="shrink-0 font-medium text-[#64748B] hover:text-[#092645]">
                Workspace
              </Link>
              {pageSegment !== 'dashboard' && (
                <>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                  <span className="truncate font-heading font-bold text-[#092645]">{currentTitle}</span>
                </>
              )}
            </div>

            {/* Filing For Switcher */}
            <div className="relative hidden min-w-0 sm:block">
              <button
                type="button"
                aria-expanded={filingMenuOpen}
                onClick={() => {
                  setFilingMenuOpen((p) => !p);
                  setNotifOpen(false);
                  setUserMenuOpen(false);
                }}
                className="inline-flex min-h-[38px] max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-2.5 py-1.5 text-xs font-medium text-[#475569] transition-colors hover:border-[#CBD5E1] hover:text-[#092645] sm:gap-2 sm:px-3"
              >
                <span className="hidden xl:inline">Filing for:</span>
                <span className="max-w-[105px] truncate font-bold text-[#092645] xl:max-w-[140px]">{userName}</span>
                <ChevronDown
                  className={cn('h-3.5 w-3.5 shrink-0 transition-transform', filingMenuOpen && 'rotate-180')}
                  aria-hidden="true"
                />
              </button>

              {filingMenuOpen && (
                <div className="fixed inset-x-3 top-[4.25rem] z-50 rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-xl sm:absolute sm:inset-x-auto sm:top-auto sm:left-0 sm:mt-2 sm:w-72">
                  <div className="rounded-lg border border-[#F58220]/30 bg-[#FFF2E6] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading text-sm font-bold text-[#092645]">{userName}</span>
                      <span className="rounded bg-[#092645] px-1.5 py-0.5 text-[10px] font-bold text-white">Active</span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-[#475569]">PAN: {userPan || 'Not linked'}</p>
                    <p className="mt-1 text-[11px] font-semibold text-[#9A4A07]">
                      Assessment Year {selectedAy}
                    </p>
                  </div>
                  <div className="mt-2 space-y-1">
                    <Link
                      href="/verify-pan"
                      onClick={() => void handleResetDraft()}
                      className="block rounded-lg px-3 py-2 text-xs font-semibold text-[#092645] hover:bg-[#F5F7FA]"
                    >
                      + Switch PAN / File for family member
                    </Link>
                    <Link
                      href="/export"
                      onClick={() => setFilingMenuOpen(false)}
                      className="flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-[#475569] hover:bg-[#F5F7FA] hover:text-[#092645]"
                    >
                      <span>Filing status &amp; downloads</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {/* Assessment Year Switcher */}
            <select
              aria-label="Assessment Year"
              value={selectedAy}
              onChange={(e) => {
                setSelectedAy(e.target.value);
                notifyWorkflowUpdated();
              }}
              className="hidden h-[38px] cursor-pointer rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-2.5 text-xs font-bold text-[#092645] outline-none hover:border-[#CBD5E1] focus:border-[#092645] md:inline-block"
            >
              {SUPPORTED_ASSESSMENT_YEARS.map((ayOption) => (
                <option key={ayOption} value={ayOption}>
                  AY {ayOption}
                </option>
              ))}
            </select>

            {/* AI Studio Shortcut */}
            <Link
              href="/chat"
              aria-label="Open AI Tax Studio"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#F58220]/40 bg-[#FFF2E6] px-2.5 py-1.5 text-xs font-bold whitespace-nowrap text-[#092645] transition-colors hover:bg-[#F58220]/20 sm:px-3"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#9A4A07]" aria-hidden="true" />
              <span className="hidden sm:inline xl:hidden">AI Studio</span>
              <span className="hidden xl:inline">AI Tax Studio</span>
            </Link>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={notifOpen}
                aria-label="Notifications"
                onClick={() => {
                  setNotifOpen((p) => !p);
                  setUserMenuOpen(false);
                  setFilingMenuOpen(false);
                }}
                className="relative grid size-10 cursor-pointer place-items-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F5F7FA] hover:text-[#092645]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#F58220]" aria-hidden="true" />
              </button>

              {notifOpen && (
                <div className="fixed inset-x-3 top-[4.25rem] z-50 max-h-[75dvh] overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-xl sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-80">
                  <p className="border-b border-[#E2E8F0] pb-2 font-heading text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Workspace Updates
                  </p>
                  <div className="mt-2 space-y-2">
                    {notifications.map((n) => (
                      <Link
                        key={n.id}
                        href={n.href}
                        onClick={() => setNotifOpen(false)}
                        className="block rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-3 transition-colors hover:border-[#092645]"
                      >
                        <p className="text-xs font-bold text-[#092645]">{n.title}</p>
                        <p className="mt-1 text-xs text-[#475569]">{n.detail}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={userMenuOpen}
                aria-label="Account menu"
                onClick={() => {
                  setUserMenuOpen((p) => !p);
                  setNotifOpen(false);
                  setFilingMenuOpen(false);
                }}
                className="grid size-10 cursor-pointer place-items-center rounded-lg bg-[#092645] text-xs font-bold text-white transition-colors hover:bg-[#153B60]"
              >
                {userInitials}
              </button>

              {userMenuOpen && (
                <div className="fixed inset-x-3 top-[4.25rem] z-50 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-64">
                  <div className="border-b border-[#E2E8F0] bg-[#F5F7FA] px-4 py-3">
                    <p className="truncate font-heading text-sm font-bold text-[#092645]">{userName}</p>
                    {userEmail && <p className="truncate text-xs text-[#64748B]">{userEmail}</p>}
                  </div>
                  <div className="divide-y divide-[#E2E8F0] text-sm">
                    <div className="py-1">
                      <Link
                        href="/verify-pan"
                        onClick={() => setUserMenuOpen(false)}
                        className="block px-4 py-2.5 text-xs font-medium text-[#092645] hover:bg-[#F5F7FA]"
                      >
                        PAN &amp; Profile Details
                      </Link>
                      <Link
                        href="/export"
                        onClick={() => setUserMenuOpen(false)}
                        className="block px-4 py-2.5 text-xs font-medium text-[#092645] hover:bg-[#F5F7FA]"
                      >
                        My Tax Returns &amp; Status
                      </Link>
                      <Link
                        href="/select-plan"
                        onClick={() => setUserMenuOpen(false)}
                        className="block px-4 py-2.5 text-xs font-medium text-[#092645] hover:bg-[#F5F7FA]"
                      >
                        Filing Plan Checkout
                      </Link>
                      <Link
                        href="/refund"
                        onClick={() => setUserMenuOpen(false)}
                        className="block px-4 py-2.5 text-xs font-medium text-[#092645] hover:bg-[#F5F7FA]"
                      >
                        Refund Status Guidance
                      </Link>
                    </div>
                    <div className="py-1">
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          setPwError(null);
                          setPwSuccess(null);
                          setSecurityOpen(true);
                        }}
                        className="flex w-full cursor-pointer items-center gap-2 px-4 py-2.5 text-left text-xs font-medium text-[#092645] hover:bg-[#F5F7FA]"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-[#F58220]" aria-hidden="true" />
                        <span>Account &amp; Password Security</span>
                      </button>
                      <Link
                        href="/trust"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#475569] hover:bg-[#F5F7FA] hover:text-[#092645]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Security &amp; Privacy</span>
                      </Link>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full cursor-pointer items-center gap-2 px-4 py-2.5 text-left text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]"
                      >
                        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Log out</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 p-3.5 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl min-w-0">
            <DashboardNameContext.Provider value={userName}>{children}</DashboardNameContext.Provider>
          </div>
        </main>

        <Dialog
          open={securityOpen}
          onClose={() => setSecurityOpen(false)}
          title="Account & Password Security"
          description="Review your authenticated account details, update your password, or revoke active sessions across devices."
        >
          <div className="space-y-5">
            <div className="grid gap-3 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-4 sm:grid-cols-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Signed-In Email</p>
                <p className="mt-1 truncate text-xs font-semibold text-[#092645]">{userEmail || 'Authenticated Taxpayer'}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Auth Method &amp; Role</p>
                <p className="mt-1 text-xs font-semibold capitalize text-[#092645]">
                  {apiProvider} • {apiRole}
                </p>
              </div>
            </div>

            {pwError && (
              <Alert variant="error" title="Password update failed">
                {pwError}
              </Alert>
            )}
            {pwSuccess && (
              <Alert variant="success" title="Security updated">
                {pwSuccess}
              </Alert>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3.5">
              <FormField label="Current Password" htmlFor="sec-current-pw" required>
                <Input
                  id="sec-current-pw"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  placeholder="Enter current password"
                />
              </FormField>
              <FormField
                label="New Password"
                htmlFor="sec-new-pw"
                required
                hint="Minimum 8 characters. Updating rotates all active bearer tokens."
              >
                <Input
                  id="sec-new-pw"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Enter a strong new password"
                />
              </FormField>
              <FormField label="Confirm New Password" htmlFor="sec-confirm-pw" required>
                <Input
                  id="sec-confirm-pw"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Re-enter new password"
                />
              </FormField>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleLogout}
                  className="text-[#B91C1C] hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                >
                  <LogOut className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Sign out all sessions
                </Button>
                <Button type="submit" size="sm" loading={pwLoading}>
                  Update Password
                </Button>
              </div>
            </form>
          </div>
        </Dialog>
      </div>
    </div>
  );
}
