'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  Check,
  ChevronDown,
  Download,
  FileText,
  Headphones,
  HelpCircle,
  MessageSquare,
  Pencil,
  Plus,
  Receipt,
  ShieldCheck,
  Trash2,
  User,
  Video,
} from 'lucide-react';
import { formatPrice, initiatePayUCheckout, usePaymentPlans } from '@/lib/payu';
import { hasCapitalGainsOrLosses, investmentQuoteHref } from '@/lib/filing-price';
import { formatAssessmentYearLabel, useSelectedAssessmentYear } from '@/lib/assessmentYear';
import { extractApiError, getApiBaseUrl, getAuthToken } from '@/lib/auth-client';
import { useTaxEstimate } from '@/lib/tax-estimate';
import { BRAND_NAME } from '@/lib/brand';
import { formatINR, useStorageItem, writeClientStorage } from '@/lib/format';
import { ITR_FILING_STEPS } from '@/lib/filing-steps';
import { notifyWorkflowUpdated } from '@/lib/workflow';
import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
  Drawer,
  ErrorState,
  FormField,
  Input,
  PageHeader,
  ProgressBar,
  Select,
  Skeleton,
  Stepper,
} from '@/components/ui';

type Form16Employer = {
  filename: string;
  employer_name: string;
  gross_salary: number;
  tds_deducted: number;
};

type BankAccountItem = {
  id: number;
  bank_name: string;
  masked_number: string;
  ifsc_code: string;
  account_type: string;
  is_primary: boolean;
};

type TaxProfileState = {
  gross_salary: number;
  deductions_80c: number;
  tds_deducted: number;
  home_loan_interest: number;
  capital_gains: number;
  other_income: number;
  interest_income: number;
  dividend_income: number;
  house_property_income: number;
  business_income: number;
  salary_exemptions: number;
  professional_tax: number;
  deductions_80d: number;
  nps_80ccd1b: number;
  employer_nps_80ccd2: number;
  donations_80g: number;
  interest_80tta: number;
  tcs_paid: number;
  advance_tax_paid: number;
  self_assessment_tax: number;
  employer_name: string;
  pan: string;
  dob: string;
  age_group: 'below60' | 'senior' | 'super';
  residential_status: 'resident' | 'nri';
  phone: string;
  address: string;
  city: string;
  pincode: string;
  review_confirmed: boolean;
  review_confirmed_at: string | null;
};

const emptyProfile: TaxProfileState = {
  gross_salary: 0,
  deductions_80c: 0,
  tds_deducted: 0,
  home_loan_interest: 0,
  capital_gains: 0,
  other_income: 0,
  interest_income: 0,
  dividend_income: 0,
  house_property_income: 0,
  business_income: 0,
  salary_exemptions: 0,
  professional_tax: 0,
  deductions_80d: 0,
  nps_80ccd1b: 0,
  employer_nps_80ccd2: 0,
  donations_80g: 0,
  interest_80tta: 0,
  tcs_paid: 0,
  advance_tax_paid: 0,
  self_assessment_tax: 0,
  employer_name: '',
  pan: '',
  dob: '',
  age_group: 'below60',
  residential_status: 'resident',
  phone: '',
  address: '',
  city: '',
  pincode: '',
  review_confirmed: false,
  review_confirmed_at: null,
};

function parseLocalDraft(storedTaxJson: string | null, storedPan: string): TaxProfileState {
  if (!storedTaxJson) return { ...emptyProfile, pan: storedPan };
  try {
    const parsed = JSON.parse(storedTaxJson);
    return {
      ...emptyProfile,
      gross_salary: Number(parsed.gross_salary || 0),
      deductions_80c: Number(parsed.deductions_80c ?? 0),
      tds_deducted: Number(parsed.tds_deducted ?? 0),
      capital_gains: Number(parsed.capital_gains ?? 0),
      other_income: Number(parsed.other_income ?? 0),
      home_loan_interest: Number(parsed.home_loan_interest ?? 0),
      salary_exemptions: Number(parsed.salary_exemptions ?? 0),
      deductions_80d: Number(parsed.deductions_80d ?? 0),
      employer_name: parsed.employer_name || '',
      pan: parsed.pan || storedPan,
    };
  } catch {
    return { ...emptyProfile, pan: storedPan };
  }
}

export default function TaxSummaryReviewPage() {
  const [selectedAy] = useSelectedAssessmentYear();
  const { result, error: estimateError, refresh } = useTaxEstimate(selectedAy);
  const { plans, error: priceError } = usePaymentPlans();

  const [guidancePaymentStatus, setGuidancePaymentStatus] = useState<'confirmed' | 'simulated' | null>(null);
  const storedName = useStorageItem('verified_name', 'Taxpayer') || 'Taxpayer';
  const storedPan = useStorageItem('verified_pan');
  const storedTaxJson = useStorageItem('parsedTaxData');

  const localDraft: TaxProfileState = parseLocalDraft(storedTaxJson || null, storedPan);

  const userName = storedName;
  const [savedProfile, setSavedProfile] = useState<TaxProfileState | null>(null);
  const profileData = savedProfile ?? localDraft;
  const setProfileData = setSavedProfile;

  const [selectedRegime, setSelectedRegime] = useState<'new' | 'old'>('new');
  const [form16Employers, setForm16Employers] = useState<Form16Employer[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccountItem[]>([]);
  const [newBank, setNewBank] = useState({ bank_name: '', ifsc_code: '', account_number: '', account_type: 'savings', is_primary: true });
  const [addingBank, setAddingBank] = useState(false);
  const [bankError, setBankError] = useState('');
  const [confirmingReturn, setConfirmingReturn] = useState(false);
  const [confirmMsg, setConfirmMsg] = useState('');

  const [regimeOverride, setRegimeItr] = useState<string | null>(null);
  const itrType =
    regimeOverride ??
    (profileData.business_income > 0
      ? 'ITR-3'
      : hasCapitalGainsOrLosses(profileData.capital_gains)
      ? 'ITR-2'
      : 'ITR-1');
  const setItrType = setRegimeItr;

  const [accordionOpen, setAccordionOpen] = useState({
    personal: true,
    income: true,
    taxes: true,
  });

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState<TaxProfileState>(emptyProfile);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const [expertModalOpen, setExpertModalOpen] = useState(false);
  const [liveCallModalOpen, setLiveCallModalOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [detailedModalOpen, setDetailedModalOpen] = useState(false);

  const [isPayingExpert, setIsPayingExpert] = useState(false);
  const [isPayingLiveCall, setIsPayingLiveCall] = useState(false);
  const [expertPaymentError, setExpertPaymentError] = useState('');
  const [liveCallPaymentError, setLiveCallPaymentError] = useState('');

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;

    const controller = new AbortController();
    const API_URL = getApiBaseUrl();

    fetch(`${API_URL}/api/profile`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (controller.signal.aborted || !data) return;
        setForm16Employers(data.form16_employers ?? []);
        if (Object.keys(data).length === 0) return;

        const base = parseLocalDraft(localStorage.getItem('parsedTaxData'), localStorage.getItem('verified_pan') || '');
        const merged: TaxProfileState = {
          gross_salary: Number(data.gross_salary ?? base.gross_salary),
          deductions_80c: Number(data.deductions_80c ?? base.deductions_80c),
          tds_deducted: Number(data.tds_deducted ?? base.tds_deducted),
          home_loan_interest: Number(data.home_loan_interest ?? base.home_loan_interest),
          capital_gains: Number(data.capital_gains ?? base.capital_gains),
          other_income: Number(data.other_income ?? base.other_income),
          interest_income: Number(data.interest_income ?? 0),
          dividend_income: Number(data.dividend_income ?? 0),
          house_property_income: Number(data.house_property_income ?? 0),
          business_income: Number(data.business_income ?? 0),
          salary_exemptions: Number(data.salary_exemptions ?? base.salary_exemptions),
          professional_tax: Number(data.professional_tax ?? 0),
          deductions_80d: Number(data.deductions_80d ?? base.deductions_80d),
          nps_80ccd1b: Number(data.nps_80ccd1b ?? 0),
          employer_nps_80ccd2: Number(data.employer_nps_80ccd2 ?? 0),
          donations_80g: Number(data.donations_80g ?? 0),
          interest_80tta: Number(data.interest_80tta ?? 0),
          tcs_paid: Number(data.tcs_paid ?? 0),
          advance_tax_paid: Number(data.advance_tax_paid ?? 0),
          self_assessment_tax: Number(data.self_assessment_tax ?? 0),
          employer_name: data.employer_name || base.employer_name,
          pan: data.pan || base.pan,
          dob: data.dob || '',
          age_group: data.age_group === 'senior' || data.age_group === 'super' ? data.age_group : 'below60',
          residential_status: data.residential_status === 'nri' ? 'nri' : 'resident',
          phone: data.phone || '',
          address: data.address || '',
          city: data.city || '',
          pincode: data.pincode || '',
          review_confirmed: Boolean(data.review_confirmed),
          review_confirmed_at: data.review_confirmed_at || null,
        };
        setSavedProfile(merged);
        setEditForm(merged);
        if (data.selected_regime === 'old' || data.selected_regime === 'new') {
          setSelectedRegime(data.selected_regime);
        }
        setRegimeItr(
          data.recommended_itr_form ||
            (merged.business_income > 0
              ? 'ITR-3'
              : hasCapitalGainsOrLosses(merged.capital_gains)
              ? 'ITR-2'
              : 'ITR-1'),
        );
      })
      .catch(() => {});

    fetch(`${API_URL}/api/profile/bank-accounts`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!controller.signal.aborted && Array.isArray(data?.bank_accounts)) {
          setBankAccounts(data.bank_accounts);
        }
      })
      .catch(() => {});

    const query = new URLSearchParams(window.location.search);
    const txnid = query.get('txnid');
    const payState = query.get('payment');
    if ((payState === 'success' || payState === 'simulated') && txnid) {
      fetch(`${API_URL}/api/payment/status/${encodeURIComponent(txnid)}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((payment) => {
          if (!controller.signal.aborted && payment?.plan_id === 'guidance_call') {
            if (payment?.status === 'success' && !payment?.simulated) {
              setGuidancePaymentStatus('confirmed');
            } else if (payment?.status === 'simulated' || payment?.simulated) {
              setGuidancePaymentStatus('simulated');
            }
          }
        })
        .catch(() => {});
    }

    return () => controller.abort();
  }, [selectedAy]);

  const handlePayExpert = async () => {
    setIsPayingExpert(true);
    setExpertPaymentError('');
    try {
      await initiatePayUCheckout({
        planId: 'expert',
        assessmentYear: selectedAy,
        firstname: userName.split(' ')[0] || undefined,
        phone: profileData.phone || undefined,
      });
    } catch (err) {
      setExpertPaymentError(err instanceof Error ? err.message : 'Could not start PayU checkout. Please try again.');
      setIsPayingExpert(false);
    }
  };

  const handlePayLiveCall = async () => {
    setIsPayingLiveCall(true);
    setLiveCallPaymentError('');
    try {
      await initiatePayUCheckout({
        planId: 'guidance_call',
        assessmentYear: selectedAy,
        firstname: userName.split(' ')[0] || undefined,
        phone: profileData.phone || undefined,
      });
    } catch (err) {
      setLiveCallPaymentError(err instanceof Error ? err.message : 'Could not start PayU checkout. Please try again.');
      setIsPayingLiveCall(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveError('');

    const updated: TaxProfileState = {
      ...editForm,
      pan: editForm.pan.trim().toUpperCase(),
      gross_salary: Number(editForm.gross_salary || 0),
      deductions_80c: Number(editForm.deductions_80c || 0),
      tds_deducted: Number(editForm.tds_deducted || 0),
      home_loan_interest: Number(editForm.home_loan_interest || 0),
      other_income: Number(editForm.other_income || 0),
      interest_income: Number(editForm.interest_income || 0),
      dividend_income: Number(editForm.dividend_income || 0),
      house_property_income: Number(editForm.house_property_income || 0),
      business_income: Number(editForm.business_income || 0),
      capital_gains: Number(editForm.capital_gains || 0),
      salary_exemptions: Number(editForm.salary_exemptions || 0),
      professional_tax: Number(editForm.professional_tax || 0),
      deductions_80d: Number(editForm.deductions_80d || 0),
      nps_80ccd1b: Number(editForm.nps_80ccd1b || 0),
      employer_nps_80ccd2: Number(editForm.employer_nps_80ccd2 || 0),
      donations_80g: Number(editForm.donations_80g || 0),
      interest_80tta: Number(editForm.interest_80tta || 0),
      tcs_paid: Number(editForm.tcs_paid || 0),
      advance_tax_paid: Number(editForm.advance_tax_paid || 0),
      self_assessment_tax: Number(editForm.self_assessment_tax || 0),
      employer_name: editForm.employer_name.trim(),
      review_confirmed: false,
    };

    try {
      const token = getAuthToken();
      if (!token) throw new Error('Sign in to save your tax details.');
      const response = await fetch(`${getApiBaseUrl()}/api/profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ...updated, assessment_year: selectedAy }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(extractApiError(data, response.status, 'Could not save your tax details. Please try again.'));
      }
      setProfileData(updated);
      setItrType(
        data?.recommended_itr_form ||
          (updated.business_income > 0
            ? 'ITR-3'
            : hasCapitalGainsOrLosses(updated.capital_gains)
            ? 'ITR-2'
            : 'ITR-1'),
      );
      writeClientStorage('parsedTaxData', JSON.stringify(updated));
      if (updated.pan) writeClientStorage('verified_pan', updated.pan);
      notifyWorkflowUpdated();
      refresh();
      setEditModalOpen(false);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save your tax details.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmReview = async () => {
    setConfirmingReturn(true);
    setConfirmMsg('');
    try {
      const token = getAuthToken();
      if (!token) throw new Error('Sign in to confirm review details.');
      const res = await fetch(`${getApiBaseUrl()}/api/profile/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ assessment_year: selectedAy }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractApiError(data, res.status, 'Could not confirm return draft.'));
      }
      setSavedProfile((prev) => ({
        ...(prev ?? profileData),
        review_confirmed: true,
        review_confirmed_at: data?.review_confirmed_at || new Date().toISOString(),
      }));
      setConfirmMsg('Return details confirmed. Proceed to Compare Regimes to finalize your selection.');
      notifyWorkflowUpdated();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to confirm review details.');
    } finally {
      setConfirmingReturn(false);
    }
  };

  const handleAddBank = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingBank(true);
    setBankError('');
    try {
      const token = getAuthToken();
      if (!token) throw new Error('Sign in to add a bank account.');
      const res = await fetch(`${getApiBaseUrl()}/api/profile/bank-accounts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(newBank),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractApiError(data, res.status, 'Invalid bank account details.'));
      }
      const savedBank = data?.bank_account ?? data;
      setBankAccounts((prev) => [
        ...(newBank.is_primary ? prev.map((b) => ({ ...b, is_primary: false })) : prev),
        savedBank,
      ]);
      setNewBank({ bank_name: '', ifsc_code: '', account_number: '', account_type: 'savings', is_primary: false });
    } catch (err) {
      setBankError(err instanceof Error ? err.message : 'Unable to save bank account.');
    } finally {
      setAddingBank(false);
    }
  };

  const handleDeleteBank = async (id: number) => {
    const token = getAuthToken();
    if (!token) return;
    const res = await fetch(`${getApiBaseUrl()}/api/profile/bank-accounts/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setBankAccounts((prev) => prev.filter((b) => b.id !== id));
    }
  };

  const openEditModal = () => {
    setEditForm({ ...profileData });
    setSaveError('');
    setEditModalOpen(true);
  };

  const needsInvestmentQuote = hasCapitalGainsOrLosses(profileData.capital_gains) || profileData.business_income > 0;
  const filingHref = needsInvestmentQuote ? investmentQuoteHref : '/compare';
  const filingAction = needsInvestmentQuote ? 'View Specialist Quote Options' : 'Compare Regimes & Select';

  const activeEstimate = selectedRegime === 'new' ? result?.new_regime : result?.old_regime;
  const totalOtherOrdinaryIncome =
    profileData.other_income +
    profileData.interest_income +
    profileData.dividend_income +
    profileData.house_property_income;
  const gross = activeEstimate?.gross_income ?? profileData.gross_salary + totalOtherOrdinaryIncome;
  const tds =
    activeEstimate?.taxes_paid ??
    profileData.tds_deducted + profileData.tcs_paid + profileData.advance_tax_paid + profileData.self_assessment_tax;
  const refund = activeEstimate ? Math.round(tds - activeEstimate.total_tax) : undefined;
  const taxableRatio =
    gross > 0 && activeEstimate ? Math.min(100, Math.round((activeEstimate.taxable_income / gross) * 100)) : 0;

  return (
    <div className="space-y-6 pb-20">
      <Stepper steps={ITR_FILING_STEPS} activeStepIndex={2} />

      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Review Return' }]}
        title="Review your tax return"
        subtitle={`Verify identity, income, deductions, and bank refund details for ${formatAssessmentYearLabel(selectedAy)}.`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setSupportModalOpen(true)}>
              <MessageSquare className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
              <span>Support</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={openEditModal}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>Edit Figures</span>
            </Button>
          </>
        }
      />

      {guidancePaymentStatus === 'confirmed' && (
        <Alert variant="success" title="Live guidance payment confirmed">
          PayU confirmed your guidance session payment.{' '}
          <Link href="/contact" className="font-semibold underline">
            Contact support
          </Link>{' '}
          to arrange your session.
        </Alert>
      )}
      {guidancePaymentStatus === 'simulated' && (
        <Alert variant="warning" title="Test-mode PayU callback received">
          Your guidance payment ran in PayU test/sandbox mode and does not confirm a live charge.
        </Alert>
      )}
      {confirmMsg && <Alert variant="success">{confirmMsg}</Alert>}
      {saveError && !editModalOpen && <Alert variant="error">{saveError}</Alert>}

      {/* Missing / Additional Income Prompt */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#F58220]/30 bg-[#FFF2E6] px-5 py-3.5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5 text-sm text-[#092645]">
          <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9A4A07]" aria-hidden="true" />
          <p className="text-xs sm:text-sm">
            <strong>Need to adjust salary, interest, 80C, or home loan details?</strong> Update any field before comparing regimes or checking out.
          </p>
        </div>
        <button
          type="button"
          onClick={openEditModal}
          className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center self-start text-xs font-bold text-[#092645] underline-offset-4 hover:underline sm:self-auto"
        >
          Edit Details →
        </button>
      </div>

      {/* Multi-Employer Form 16 Table */}
      {form16Employers.length > 0 && (
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div>
              <h2 className="font-heading text-base font-bold text-[#092645]">Form 16 figures by employer</h2>
              <p className="mt-0.5 text-xs text-[#475569]">
                Confirm each employer import against your PDFs. Review annual 80C deductions separately so they are counted once.
              </p>
            </div>
            <Link href="/upload" className="text-xs font-semibold text-[#092645] underline">
              Replace uploaded PDFs
            </Link>
          </div>
          <div className="mt-4 overflow-x-auto rounded-lg border border-[#E2E8F0]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F5F7FA] text-xs font-bold uppercase tracking-wider text-[#475569]">
                <tr>
                  <th scope="col" className="px-4 py-2.5">Employer</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Salary</th>
                  <th scope="col" className="px-4 py-2.5 text-right">TDS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {form16Employers.map((employer, index) => (
                  <tr key={index}>
                    <th scope="row" className="px-4 py-3 font-semibold text-[#092645]">
                      {employer.employer_name}
                      <span className="block break-all text-xs font-normal text-[#64748B]">{employer.filename}</span>
                    </th>
                    <td className="px-4 py-3 text-right whitespace-nowrap font-semibold text-[#092645] tabular-nums">
                      {formatINR(employer.gross_salary, 2)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap font-semibold text-[#092645] tabular-nums">
                      {formatINR(employer.tds_deducted, 2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Main Summary + Right Assistance Cards */}
      <div className="grid items-start gap-6 xl:grid-cols-12">
        {/* Left 8 Cols: Tax Summary */}
        <Card className="overflow-hidden xl:col-span-8">
          <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] bg-[#092645] px-6 py-5 text-white sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-[#F58220] px-2 py-0.5 text-[11px] font-bold text-[#092645]">
                  {itrType}
                </span>
                <span className="text-xs text-slate-300">Assessment Year {selectedAy}</span>
              </div>
              <h2 className="mt-1.5 font-heading text-xl font-bold">Estimated Tax Computation</h2>
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-white/15 bg-[#153B60] p-1">
              {(['new', 'old'] as const).map((regime) => (
                <button
                  key={regime}
                  type="button"
                  onClick={() => setSelectedRegime(regime)}
                  aria-pressed={selectedRegime === regime}
                  className={`min-h-[36px] cursor-pointer rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                    selectedRegime === regime
                      ? 'bg-[#F58220] text-[#092645]'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  {regime === 'new' ? 'New Regime' : 'Old Regime'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-5 p-6">
            {estimateError ? (
              <ErrorState title="Calculation notice" message={estimateError} onRetry={refresh} />
            ) : !result ? (
              <div role="status" className="space-y-3">
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : null}

            {(result?.warnings ?? []).map((warning) => (
              <Alert key={warning} variant="warning">
                {warning}
              </Alert>
            ))}

            {/* Financial Rows */}
            <div className="space-y-4">
              <div>
                <div className="mb-1.5 flex justify-between text-sm font-semibold text-[#092645]">
                  <span>Gross Total Income (Saved)</span>
                  <span className="font-mono font-bold tabular-nums">{formatINR(gross)}</span>
                </div>
                <ProgressBar value={gross > 0 ? 100 : 0} label="Gross total income" tone="navy" />
              </div>

              <div>
                <div className="mb-1.5 flex justify-between text-sm font-semibold text-[#092645]">
                  <span>Taxable Income (Estimated · {selectedRegime === 'new' ? 'New' : 'Old'})</span>
                  <span className="font-mono font-bold tabular-nums">{formatINR(activeEstimate?.taxable_income)}</span>
                </div>
                <ProgressBar value={taxableRatio} label="Taxable income share of gross" tone="orange" />
              </div>

              <dl className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-4 text-sm">
                <div className="flex justify-between py-3">
                  <dt className="text-[#475569]">Total Estimated Tax (incl. 4% Cess)</dt>
                  <dd className="font-mono font-bold text-[#092645] tabular-nums">{formatINR(activeEstimate?.total_tax)}</dd>
                </div>
                <div className="flex justify-between py-3">
                  <dt className="text-[#475569]">TDS / Tax Credits Recorded</dt>
                  <dd className="font-mono font-bold text-[#092645] tabular-nums">{formatINR(tds)}</dd>
                </div>
                {result && (
                  <div className="flex justify-between py-3">
                    <dt className="text-[#475569]">Regime Difference ({result.recommendation.regime === 'new' ? 'New' : 'Old'} saves)</dt>
                    <dd className="font-mono font-bold text-[#15803D] tabular-nums">{formatINR(result.recommendation.savings)}</dd>
                  </div>
                )}
                <div className="flex justify-between py-3.5 text-base font-extrabold">
                  <dt className={refund === undefined ? 'text-[#092645]' : refund >= 0 ? 'text-[#15803D]' : 'text-[#B45309]'}>
                    {refund === undefined
                      ? 'Estimated Refund / Balance'
                      : refund >= 0
                      ? 'Estimated Refund'
                      : 'Estimated Tax Still Payable'}
                  </dt>
                  <dd className="font-mono text-[#092645] tabular-nums">
                    {refund === undefined ? '—' : formatINR(Math.abs(refund))}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" disabled={!result} onClick={() => setDetailedModalOpen(true)}>
                  View Detailed Breakdown
                </Button>
                <Button
                  type="button"
                  variant={profileData.review_confirmed ? 'secondary' : 'navy'}
                  size="sm"
                  loading={confirmingReturn}
                  onClick={() => void handleConfirmReview()}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{profileData.review_confirmed ? 'Return Confirmed' : 'Confirm Return Details'}</span>
                </Button>
              </div>
              <Link href={filingHref} className="btn-primary">
                <span>{filingAction}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F5F7FA] px-6 py-3.5 text-xs">
            <span className="text-[#475569]">Questions about a section or exemption?</span>
            <Link href="/chat" className="inline-flex min-h-[36px] items-center font-semibold text-[#092645] underline-offset-4 hover:underline">
              Ask AI Tax Studio →
            </Link>
          </div>
        </Card>

        {/* Right 4 Cols: Expert & Guidance Options */}
        <div className="space-y-4 xl:col-span-4">
          <Card className="space-y-3 p-5">
            <Badge variant="navy">
              <Award className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Expert Filing</span>
            </Badge>
            <div>
              <h3 className="font-heading text-base font-bold text-[#092645]">Need an expert to file?</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                Book full specialist review and return filing assistance.
                {plans ? ` Total ${formatPrice(plans.expert.total)} incl. GST.` : ''}
              </p>
            </div>
            <Button variant="navy" className="w-full" onClick={() => setExpertModalOpen(true)}>
              Hire an Expert
            </Button>
          </Card>

          <Card className="space-y-3 p-5">
            <Badge variant="orange" dot>
              <span>Live Guidance</span>
            </Badge>
            <div>
              <h3 className="font-heading text-base font-bold text-[#092645]">30-minute live guidance call</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                Walk through your return step by step with a filing specialist.
                {plans ? ` Session fee ${formatPrice(plans.guidance_call.total)} incl. GST.` : ''}
              </p>
            </div>
            <Button variant="secondary" className="w-full" onClick={() => setLiveCallModalOpen(true)}>
              Book Live Filing Call
            </Button>
          </Card>

          <Link href={filingHref} className="btn-primary w-full">
            <span>{filingAction}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* ITR Type & Regime Selection Cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="flex items-start gap-4 p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#F5F7FA] text-[#092645]">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#64748B]">Applicable Form:</span>
              <Badge variant="navy">{itrType}</Badge>
            </div>
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#475569]">
              <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
              <span>{needsInvestmentQuote ? 'Capital gains require ITR-2 review' : 'Salary & ordinary interest income'}</span>
            </p>
          </div>
        </Card>

        <Card className="flex items-start gap-4 p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
            <Award className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#64748B]">Viewing Regime:</span>
              <Badge variant="orange">{selectedRegime === 'new' ? 'New Regime' : 'Old Regime'}</Badge>
            </div>
            <p className="mt-1.5 text-xs text-[#475569]">
              {selectedRegime === 'new' ? 'Section 115BAC lower slab rates' : 'Traditional slabs with 80C & housing deductions'}
            </p>
          </div>
        </Card>
      </div>

      {/* Structured Calculation Details Accordions */}
      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div>
            <h2 className="font-heading text-lg font-bold text-[#092645]">Your Tax Profile Breakdown</h2>
            <p className="text-xs text-[#64748B]">Review saved details carefully and update if any component changed.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" size="sm" onClick={openEditModal}>
              Add / Edit Details
            </Button>
            <Button variant="ghost" size="sm" onClick={() => window.print()}>
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Print Summary</span>
            </Button>
          </div>
        </div>

        {/* 1. Personal Details */}
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0]">
          <button
            type="button"
            aria-expanded={accordionOpen.personal}
            onClick={() => setAccordionOpen((prev) => ({ ...prev, personal: !prev.personal }))}
            className="flex min-h-[54px] w-full cursor-pointer items-center justify-between bg-[#F5F7FA] px-4 py-3 text-left transition-colors hover:bg-[#E2E8F0]/40"
          >
            <span className="flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
                <User className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-heading text-sm font-bold text-[#092645]">Personal &amp; PAN Details</span>
            </span>
            <ChevronDown
              className={`h-4 w-4 text-[#475569] transition-transform ${accordionOpen.personal ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
          {accordionOpen.personal && (
            <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0] bg-white px-4">
              <dl className="divide-y divide-[#E2E8F0] text-xs sm:text-sm">
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="text-[#475569]">Taxpayer Name &amp; Age Bracket</dt>
                  <dd className="font-semibold text-[#092645] sm:text-right">
                    {userName} · {profileData.age_group === 'super' ? '80+ Super Senior' : profileData.age_group === 'senior' ? '60–79 Senior' : 'Under 60'}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="text-[#475569]">PAN &amp; Date of Birth</dt>
                  <dd className="font-mono font-bold text-[#092645] sm:text-right">
                    {profileData.pan || 'Not linked'} {profileData.dob ? `· ${profileData.dob}` : ''}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="text-[#475569]">Residential Status &amp; AY</dt>
                  <dd className="font-semibold text-[#092645] sm:text-right">
                    {profileData.residential_status === 'nri' ? 'Non-Resident (NRI)' : 'Resident Indian'} · AY {selectedAy}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <dt className="text-[#475569]">Address &amp; Phone</dt>
                  <dd className="font-semibold text-[#092645] sm:text-right">
                    {[profileData.address, profileData.city, profileData.pincode].filter(Boolean).join(', ') || 'Not entered'}
                    {profileData.phone ? ` · ${profileData.phone}` : ''}
                  </dd>
                </div>
              </dl>

              {/* Refund Bank Accounts */}
              <div className="py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-[#092645]" aria-hidden="true" />
                    <span className="font-heading text-xs font-bold uppercase tracking-wider text-[#092645]">
                      Refund Bank Accounts
                    </span>
                  </div>
                  <Badge variant="navy">{bankAccounts.length} linked</Badge>
                </div>

                {bankError && <Alert variant="error">{bankError}</Alert>}

                {bankAccounts.length > 0 && (
                  <ul className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-[#F5F7FA]">
                    {bankAccounts.map((acct) => (
                      <li key={acct.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs">
                        <div className="min-w-0 flex-1">
                          <span className="font-bold text-[#092645]">{acct.bank_name}</span>
                          <span className="ml-2 font-mono text-[#475569]">
                            {acct.masked_number} · {acct.ifsc_code}
                          </span>
                          {acct.is_primary && <span className="ml-2 font-semibold text-[#15803D]">(Primary Refund)</span>}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBank(acct.id)}
                          aria-label={`Remove bank account ${acct.bank_name}`}
                          className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-[#B91C1C] hover:bg-[#FEF2F2]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <form onSubmit={handleAddBank} className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                  <Input
                    type="text"
                    placeholder="Bank Name"
                    value={newBank.bank_name}
                    onChange={(e) => setNewBank({ ...newBank, bank_name: e.target.value })}
                    required
                  />
                  <Input
                    type="text"
                    placeholder="IFSC (e.g. HDFC0001234)"
                    maxLength={11}
                    value={newBank.ifsc_code}
                    onChange={(e) => setNewBank({ ...newBank, ifsc_code: e.target.value.toUpperCase() })}
                    required
                  />
                  <Input
                    type="text"
                    placeholder="Account Number"
                    value={newBank.account_number}
                    onChange={(e) => setNewBank({ ...newBank, account_number: e.target.value.replace(/\D/g, '') })}
                    required
                  />
                  <Button type="submit" variant="secondary" size="sm" loading={addingBank}>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Bank</span>
                  </Button>
                </form>
              </div>
            </div>
          )}
        </div>

        {/* 2. Income Details */}
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0]">
          <button
            type="button"
            aria-expanded={accordionOpen.income}
            onClick={() => setAccordionOpen((prev) => ({ ...prev, income: !prev.income }))}
            className="flex min-h-[54px] w-full cursor-pointer items-center justify-between bg-[#F5F7FA] px-4 py-3 text-left transition-colors hover:bg-[#E2E8F0]/40"
          >
            <span className="flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-lg bg-[#092645] text-white">
                <Briefcase className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-heading text-sm font-bold text-[#092645]">Income Sources</span>
            </span>
            <span className="flex items-center gap-3">
              <span className="font-mono text-sm font-bold text-[#092645] tabular-nums">{formatINR(gross)}</span>
              <ChevronDown
                className={`h-4 w-4 text-[#475569] transition-transform ${accordionOpen.income ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </span>
          </button>
          {accordionOpen.income && (
            <dl className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0] bg-white px-4 text-xs sm:text-sm">
              <div className="flex justify-between gap-3 py-3">
                <dt className="text-[#475569]">
                  Salary Income{profileData.employer_name ? ` (${profileData.employer_name})` : ''}
                </dt>
                <dd className="shrink-0 font-mono font-semibold text-[#092645] tabular-nums">{formatINR(profileData.gross_salary)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-3">
                <dt className="text-[#475569]">Interest &amp; Dividend Income</dt>
                <dd className="shrink-0 font-mono font-semibold text-[#092645] tabular-nums">
                  {formatINR(profileData.interest_income + profileData.dividend_income)}
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-3">
                <dt className="text-[#475569]">Other Ordinary Income &amp; House Property</dt>
                <dd className="shrink-0 font-mono font-semibold text-[#092645] tabular-nums">
                  {formatINR(profileData.other_income + profileData.house_property_income)}
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-3">
                <dt className="text-[#475569]">Capital Gains / Business Income</dt>
                <dd className="shrink-0 font-mono font-semibold text-[#092645] tabular-nums">
                  {formatINR(profileData.capital_gains + profileData.business_income)}
                </dd>
              </div>
            </dl>
          )}
        </div>

        {/* 3. Deductions & Taxes Paid */}
        <div className="overflow-hidden rounded-xl border border-[#E2E8F0]">
          <button
            type="button"
            aria-expanded={accordionOpen.taxes}
            onClick={() => setAccordionOpen((prev) => ({ ...prev, taxes: !prev.taxes }))}
            className="flex min-h-[54px] w-full cursor-pointer items-center justify-between bg-[#F5F7FA] px-4 py-3 text-left transition-colors hover:bg-[#E2E8F0]/40"
          >
            <span className="flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
                <Receipt className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-heading text-sm font-bold text-[#092645]">Deductions &amp; Taxes Paid</span>
            </span>
            <span className="flex items-center gap-3">
              <span className="font-mono text-sm font-bold text-[#092645] tabular-nums">{formatINR(tds)}</span>
              <ChevronDown
                className={`h-4 w-4 text-[#475569] transition-transform ${accordionOpen.taxes ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </span>
          </button>
          {accordionOpen.taxes && (
            <dl className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0] bg-white px-4 text-xs sm:text-sm">
              <div className="flex justify-between gap-3 py-3">
                <dt className="text-[#475569]">TDS, TCS &amp; Advance Tax Paid</dt>
                <dd className="shrink-0 font-mono font-semibold text-[#092645] tabular-nums">{formatINR(tds)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-3">
                <dt className="text-[#475569]">Salary Exemptions (HRA / Sec 10)</dt>
                <dd className="shrink-0 font-mono font-semibold text-[#092645] tabular-nums">{formatINR(profileData.salary_exemptions)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-3">
                <dt className="text-[#475569]">Section 80C / 80D / NPS (Old Regime)</dt>
                <dd className="shrink-0 font-mono font-semibold text-[#092645] tabular-nums">
                  {formatINR(profileData.deductions_80c + profileData.deductions_80d + profileData.nps_80ccd1b)}
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-3">
                <dt className="text-[#475569]">Home Loan Interest u/s 24(b)</dt>
                <dd className="shrink-0 font-mono font-semibold text-[#092645] tabular-nums">{formatINR(profileData.home_loan_interest)}</dd>
              </div>
            </dl>
          )}
        </div>
      </Card>

      {/* Edit Tax Details Modal */}
      <Dialog
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Add or Edit Return Figures"
        description="Update taxpayer details, income sources, deductions, and taxes paid."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {saveError && <Alert variant="error">{saveError}</Alert>}

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="PAN Number" htmlFor="edit-pan">
              <Input
                id="edit-pan"
                type="text"
                maxLength={10}
                value={editForm.pan}
                onChange={(e) => setEditForm({ ...editForm, pan: e.target.value.toUpperCase() })}
                className="font-mono uppercase"
              />
            </FormField>
            <FormField label="Date of Birth" htmlFor="edit-dob">
              <Input
                id="edit-dob"
                type="text"
                placeholder="DD/MM/YYYY"
                value={editForm.dob}
                onChange={(e) => setEditForm({ ...editForm, dob: e.target.value })}
              />
            </FormField>
            <FormField label="Age Bracket" htmlFor="edit-age">
              <Select
                id="edit-age"
                value={editForm.age_group}
                onChange={(e) => setEditForm({ ...editForm, age_group: e.target.value as 'below60' | 'senior' | 'super' })}
              >
                <option value="below60">Under 60</option>
                <option value="senior">Senior (60–79)</option>
                <option value="super">Super Senior (80+)</option>
              </Select>
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Employer Name" htmlFor="edit-employer">
              <Input
                id="edit-employer"
                type="text"
                value={editForm.employer_name}
                onChange={(e) => setEditForm({ ...editForm, employer_name: e.target.value })}
                placeholder="Employer Pvt. Ltd."
              />
            </FormField>
            <FormField label="Mobile Number" htmlFor="edit-phone">
              <Input
                id="edit-phone"
                type="text"
                maxLength={15}
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                placeholder="9876543210"
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Gross Salary (₹)" htmlFor="edit-salary" required>
              <Input
                id="edit-salary"
                type="number"
                min="0"
                value={editForm.gross_salary}
                onChange={(e) => setEditForm({ ...editForm, gross_salary: Number(e.target.value) })}
                required
              />
            </FormField>
            <FormField label="Interest Income (₹)" htmlFor="edit-interest">
              <Input
                id="edit-interest"
                type="number"
                min="0"
                value={editForm.interest_income}
                onChange={(e) => setEditForm({ ...editForm, interest_income: Number(e.target.value) })}
              />
            </FormField>
            <FormField label="Other Income (₹)" htmlFor="edit-other">
              <Input
                id="edit-other"
                type="number"
                min="0"
                value={editForm.other_income}
                onChange={(e) => setEditForm({ ...editForm, other_income: Number(e.target.value) })}
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Capital Gains (₹)" htmlFor="edit-cg" hint="Non-zero requires ITR-2">
              <Input
                id="edit-cg"
                type="number"
                value={editForm.capital_gains}
                onChange={(e) => setEditForm({ ...editForm, capital_gains: Number(e.target.value) })}
              />
            </FormField>
            <FormField label="Salary Exemptions (₹)" htmlFor="edit-exempt" hint="HRA / LTA u/s 10">
              <Input
                id="edit-exempt"
                type="number"
                min="0"
                value={editForm.salary_exemptions}
                onChange={(e) => setEditForm({ ...editForm, salary_exemptions: Number(e.target.value) })}
              />
            </FormField>
            <FormField label="Section 80C (₹)" htmlFor="edit-80c" hint="Max ₹1,50,000">
              <Input
                id="edit-80c"
                type="number"
                min="0"
                max={150000}
                value={editForm.deductions_80c}
                onChange={(e) => setEditForm({ ...editForm, deductions_80c: Number(e.target.value) })}
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Health Ins. 80D (₹)" htmlFor="edit-80d">
              <Input
                id="edit-80d"
                type="number"
                min="0"
                max={100000}
                value={editForm.deductions_80d}
                onChange={(e) => setEditForm({ ...editForm, deductions_80d: Number(e.target.value) })}
              />
            </FormField>
            <FormField label="NPS 80CCD(1B) (₹)" htmlFor="edit-nps" hint="Max ₹50,000">
              <Input
                id="edit-nps"
                type="number"
                min="0"
                max={50000}
                value={editForm.nps_80ccd1b}
                onChange={(e) => setEditForm({ ...editForm, nps_80ccd1b: Number(e.target.value) })}
              />
            </FormField>
            <FormField label="Home Loan Int. 24(b)" htmlFor="edit-homeloan">
              <Input
                id="edit-homeloan"
                type="number"
                min="0"
                max={200000}
                value={editForm.home_loan_interest}
                onChange={(e) => setEditForm({ ...editForm, home_loan_interest: Number(e.target.value) })}
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="TDS Deducted (₹)" htmlFor="edit-tds" required>
              <Input
                id="edit-tds"
                type="number"
                min="0"
                value={editForm.tds_deducted}
                onChange={(e) => setEditForm({ ...editForm, tds_deducted: Number(e.target.value) })}
                required
              />
            </FormField>
            <FormField label="Advance / Self-Assessment Tax Paid (₹)" htmlFor="edit-adv">
              <Input
                id="edit-adv"
                type="number"
                min="0"
                value={editForm.advance_tax_paid}
                onChange={(e) => setEditForm({ ...editForm, advance_tax_paid: Number(e.target.value) })}
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Address Line" htmlFor="edit-addr">
              <Input
                id="edit-addr"
                type="text"
                value={editForm.address}
                onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
              />
            </FormField>
            <FormField label="City" htmlFor="edit-city">
              <Input
                id="edit-city"
                type="text"
                value={editForm.city}
                onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
              />
            </FormField>
            <FormField label="PIN Code" htmlFor="edit-pin">
              <Input
                id="edit-pin"
                type="text"
                maxLength={6}
                value={editForm.pincode}
                onChange={(e) => setEditForm({ ...editForm, pincode: e.target.value.replace(/\D/g, '') })}
              />
            </FormField>
          </div>

          <div className="flex justify-end gap-3 border-t border-[#E2E8F0] pt-4">
            <Button variant="secondary" onClick={() => setEditModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={isSaving} loadingText="Saving…">
              Save &amp; Recompute
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Detailed Calculation Modal */}
      <Dialog
        open={Boolean(detailedModalOpen && result && activeEstimate && refund !== undefined)}
        onClose={() => setDetailedModalOpen(false)}
        title="Detailed Tax Breakdown"
        description={`Estimated calculation for AY ${selectedAy} (${selectedRegime === 'new' ? 'New' : 'Old'} Regime)`}
        maxWidthClass="max-w-xl"
        footer={
          <div className="flex justify-end">
            <Button variant="navy" size="sm" onClick={() => setDetailedModalOpen(false)}>
              Close
            </Button>
          </div>
        }
      >
        {result && activeEstimate && refund !== undefined && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-4 space-y-2">
              <div className="flex justify-between font-bold text-[#092645]">
                <span>1. Gross Total Income</span>
                <span className="font-mono tabular-nums">{formatINR(gross)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#475569]">
                <span>Salary Income</span>
                <span className="font-mono tabular-nums">{formatINR(profileData.gross_salary)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#475569]">
                <span>Interest / Other Income</span>
                <span className="font-mono tabular-nums">{formatINR(profileData.other_income)}</span>
              </div>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-4 space-y-2">
              <div className="flex justify-between font-bold text-[#092645]">
                <span>2. Deductions Claimed</span>
                <span className="font-mono text-[#15803D] tabular-nums">−{formatINR(activeEstimate.total_deductions)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#475569]">
                <span>Standard Deduction</span>
                <span className="font-mono tabular-nums">{formatINR(activeEstimate.standard_deduction)}</span>
              </div>
              {selectedRegime === 'old' && (
                <>
                  <div className="flex justify-between text-xs text-[#475569]">
                    <span>Section 80C</span>
                    <span className="font-mono tabular-nums">{formatINR(result.old_regime.deductions_80c)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-[#475569]">
                    <span>Home Loan Interest u/s 24(b)</span>
                    <span className="font-mono tabular-nums">{formatINR(result.old_regime.home_loan_interest)}</span>
                  </div>
                </>
              )}
            </div>

            <div className="rounded-lg border border-[#092645]/20 bg-[#FFF2E6]/60 p-4 space-y-2">
              <div className="flex justify-between text-xs text-[#475569]">
                <span>Taxable Income</span>
                <span className="font-mono font-semibold text-[#092645] tabular-nums">
                  {formatINR(activeEstimate.taxable_income)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-[#475569]">
                <span>Surcharge &amp; 4% Cess</span>
                <span className="font-mono font-semibold text-[#092645] tabular-nums">
                  {formatINR(activeEstimate.surcharge + activeEstimate.cess)}
                </span>
              </div>
              <div className="flex justify-between font-bold text-[#092645]">
                <span>3. Estimated Total Tax</span>
                <span className="font-mono tabular-nums">{formatINR(activeEstimate.total_tax)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#475569]">
                <span>Less: TDS Credited</span>
                <span className="font-mono font-semibold text-[#15803D] tabular-nums">−{formatINR(tds)}</span>
              </div>
              <div className="flex justify-between border-t border-[#E2E8F0] pt-2 text-base font-extrabold text-[#092645]">
                <span>{refund >= 0 ? 'Estimated Refund' : 'Estimated Tax Payable'}</span>
                <span className="font-mono tabular-nums">{formatINR(Math.abs(refund))}</span>
              </div>
            </div>
          </div>
        )}
      </Dialog>

      {/* Expert Filing Slide-over Drawer */}
      <Drawer
        open={expertModalOpen}
        onClose={() => setExpertModalOpen(false)}
        title="Expert CA Tax Filing"
        subtitle="End-to-end specialist preparation and submission review."
        badge={<Badge variant="navy">CA Assisted Plan</Badge>}
        footer={
          <div className="space-y-3">
            {(expertPaymentError || priceError) && <Alert variant="error">{expertPaymentError || priceError}</Alert>}
            <Button
              variant="primary"
              className="w-full"
              loading={isPayingExpert}
              loadingText="Redirecting to PayU…"
              disabled={!plans}
              onClick={handlePayExpert}
            >
              {plans ? `Confirm & Pay ${formatPrice(plans.expert.total)}` : 'Loading plan price…'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-sm text-[#475569]">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-4 space-y-2">
            <p className="font-heading text-xs font-bold uppercase tracking-wider text-[#64748B]">Taxpayer Profile</p>
            <div className="flex justify-between text-xs">
              <span>Name</span>
              <span className="font-semibold text-[#092645]">{userName}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span>PAN</span>
              <span className="font-mono font-semibold text-[#092645]">{profileData.pan || 'Not linked'}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span>Assessment Year</span>
              <span className="font-semibold text-[#092645]">{selectedAy}</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
            <p className="font-heading text-xs font-bold uppercase tracking-wider text-[#64748B]">Payment Summary</p>
            <div className="flex justify-between border-t border-[#E2E8F0] pt-3 text-base font-bold text-[#092645]">
              <span>Total including GST</span>
              <span className="tabular-nums">{plans ? formatPrice(plans.expert.total) : 'Loading…'}</span>
            </div>
          </div>
        </div>
      </Drawer>

      {/* Live Filing Guidance Drawer */}
      <Drawer
        open={liveCallModalOpen}
        onClose={() => setLiveCallModalOpen(false)}
        title="Live Filing Guidance Call"
        subtitle={`30-minute assisted walkthrough with a ${BRAND_NAME} specialist.`}
        badge={<Badge variant="orange" dot>Live Guidance</Badge>}
        footer={
          <div className="space-y-3">
            {(liveCallPaymentError || priceError) && <Alert variant="error">{liveCallPaymentError || priceError}</Alert>}
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="block text-xs text-[#64748B]">Amount to pay (incl. GST)</span>
                <span className="font-heading text-lg font-extrabold text-[#092645] tabular-nums">
                  {plans ? formatPrice(plans.guidance_call.total) : 'Loading…'}
                </span>
              </div>
              <Button
                variant="primary"
                loading={isPayingLiveCall}
                loadingText="Opening PayU…"
                disabled={!plans}
                onClick={handlePayLiveCall}
              >
                Continue to PayU
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-5 text-sm text-[#475569]">
          <ul className="space-y-3">
            <li className="flex items-start gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
                <Video className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-[#092645]">30-minute live call</p>
                <p className="text-xs">Guided review of your Form 16 figures and regime selection.</p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
                <FileText className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-[#092645]">Step-by-step preparation assistance</p>
                <p className="text-xs">Help verifying deductions, TDS credits, and draft export steps.</p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#FFF2E6] text-[#9A4A07]">
                <Headphones className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold text-[#092645]">Post-payment arrangement</p>
                <p className="text-xs">After PayU verification, schedule directly via support.</p>
              </div>
            </li>
          </ul>

          <Alert variant="info" title="How this fee applies">
            This payment covers your live guidance session only. Self-filing plan checkout for ITR-1 export/submission is billed separately.
          </Alert>
        </div>
      </Drawer>

      {/* Support Dialog */}
      <Dialog
        open={supportModalOpen}
        onClose={() => setSupportModalOpen(false)}
        title="Tax Return Support"
        description="Get instant answers on sections, rebates, and Form 16 discrepancies."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setSupportModalOpen(false)}>
              Close
            </Button>
            <Link href="/chat" onClick={() => setSupportModalOpen(false)} className="btn-primary min-h-[38px] px-4 py-2 text-xs">
              Open AI Tax Studio
            </Link>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-[#475569]">
          Have questions about your regime recommendation, Section 80C limits, or TDS credit? Ask our AI Tax Studio or email support via Contact Support.
        </p>
      </Dialog>
    </div>
  );
}
