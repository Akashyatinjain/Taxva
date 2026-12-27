'use client';

import { useEffect, useState } from 'react';
import { CURRENT_ASSESSMENT_YEAR } from './assessmentYear';
import { extractApiError, getApiBaseUrl, getAuthToken } from './auth-client';
import { readClientStorage } from './format';

export type RegimeEstimate = {
  gross_income: number;
  salary_exemptions?: number;
  professional_tax?: number;
  standard_deduction: number;
  employer_nps_80ccd2?: number;
  deductions_80c?: number;
  deductions_80d?: number;
  nps_80ccd1b?: number;
  home_loan_interest?: number;
  donations_80g?: number;
  interest_80tta?: number;
  total_deductions: number;
  taxable_income: number;
  rounded_taxable_income?: number;
  slab_tax?: number;
  rebate_87a?: number;
  marginal_relief?: number;
  tax_liability?: number;
  surcharge: number;
  surcharge_marginal_relief: number;
  cess: number;
  total_tax: number;
  rounded_total_tax?: number;
  taxes_paid?: number;
  refund_or_payable?: number;
  itr1_eligible?: boolean;
  surcharge_applicable?: boolean;
  financial_year?: string;
  rule_source?: string;
  effective_date?: string;
  warnings?: string[];
};

export type TaxEstimate = {
  assessment_year?: string;
  financial_year?: string;
  rule_source?: string;
  effective_date?: string;
  selected_regime?: string | null;
  old_regime: RegimeEstimate & { deductions_80c: number; home_loan_interest: number };
  new_regime: RegimeEstimate;
  recommendation: { regime: 'new' | 'old'; savings: number; refund: number; best_tax: number };
  explanation?: {
    recommended_regime: 'new' | 'old';
    savings: number;
    reason: string;
    unavailable_in_new?: string[];
    eligible_to_switch?: boolean;
    tds_applied?: number;
  };
  warnings: string[];
};

export async function estimatePublicTax(inputs: Record<string, number | string>): Promise<TaxEstimate> {
  const response = await fetch(`${getApiBaseUrl()}/api/tax/compute-direct`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(inputs),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(extractApiError(data, response.status, 'Unable to calculate the estimate. Check your inputs and try again.'));
  }
  return { ...data, warnings: Array.isArray(data.warnings) ? data.warnings : [] };
}

export function useTaxEstimate(assessmentYearOverride?: string) {
  const [request, setRequest] = useState(0);
  const [response, setResponse] = useState<{ request: number; key: string; result?: TaxEstimate; error?: string }>();
  const activeAy = assessmentYearOverride || readClientStorage('taxva_selected_ay') || CURRENT_ASSESSMENT_YEAR;
  const requestKey = `${request}:${activeAy}`;

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const token = getAuthToken();
        if (!token) throw new Error('Sign in to calculate your tax estimate.');
        const res = await fetch(`${getApiBaseUrl()}/api/tax/compute`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ assessment_year: activeAy }),
          signal: controller.signal,
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          throw new Error(extractApiError(data, res.status, 'Unable to calculate your tax estimate.'));
        }
        const raw: TaxEstimate = await res.json();
        const result: TaxEstimate = { ...raw, warnings: Array.isArray(raw?.warnings) ? raw.warnings : [] };
        if (!controller.signal.aborted) setResponse({ request, key: requestKey, result });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResponse({
            request,
            key: requestKey,
            error: error instanceof Error ? error.message : 'Unable to calculate your tax estimate.',
          });
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [request, activeAy, requestKey]);

  const isLoading = response?.key !== requestKey;
  return {
    result: !isLoading ? response?.result : undefined,
    error: !isLoading ? response?.error : undefined,
    isLoading,
    refresh: () => setRequest((previous) => previous + 1),
  };
}
