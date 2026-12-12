'use client';

import { useEffect, useState } from 'react';
import { CURRENT_ASSESSMENT_YEAR } from './assessmentYear';
import { extractApiError, getApiBaseUrl, getAuthToken } from './auth-client';
import { readClientStorage, writeClientStorage } from './format';

/**
 * PayU India Payment Gateway Integration
 * Handles initiation, status verification, receipt retrieval, and form submission.
 */

export interface PayUPaymentPayload {
  planId: keyof PaymentPlans;
  firstname?: string;
  phone?: string;
  assessmentYear?: string;
  idempotencyKey?: string;
}

type FilingPrice = { base: number; discount: number; addon: number; gst: number; total: number };
export type PaymentPlans = {
  salaried: FilingPrice;
  salaried_with_planning: FilingPrice;
  expert: { total: number; base?: number; gst?: number };
  guidance_call: { total: number; base?: number; gst?: number };
};

export interface PaymentHistoryItem {
  txnid: string;
  plan_id: string;
  assessment_year?: string | null;
  amount: number;
  currency?: string;
  status: string;
  live: boolean;
  mihpayid?: string | null;
  error_message?: string | null;
  created_at?: string | null;
  paid_at?: string | null;
}

export interface FilingAccessStatus {
  txnid: string | null;
}

export const formatPrice = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

export function usePaymentPlans() {
  const [plans, setPlans] = useState<PaymentPlans>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${getApiBaseUrl()}/api/payment/plans`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Unable to load plan prices.');
        return response.json();
      })
      .then(setPlans)
      .catch(() => {
        if (!controller.signal.aborted) setError('Unable to load plan prices. Reload the page to try again.');
      });
    return () => controller.abort();
  }, []);

  return { plans, error };
}

export async function fetchFilingAccess(assessmentYear?: string): Promise<FilingAccessStatus | null> {
  const token = getAuthToken();
  if (!token) return null;
  const ay = assessmentYear || readClientStorage('taxva_selected_ay') || CURRENT_ASSESSMENT_YEAR;
  const res = await fetch(`${getApiBaseUrl()}/api/payment/filing-access?assessment_year=${encodeURIComponent(ay)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) return null;
  return res.json();
}

export async function fetchPaymentHistory(): Promise<PaymentHistoryItem[]> {
  const token = getAuthToken();
  if (!token) return [];
  const res = await fetch(`${getApiBaseUrl()}/api/payment/history`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data?.payments) ? data.payments : [];
}

export async function verifyPayUTransaction(txnid: string): Promise<Record<string, unknown>> {
  const token = getAuthToken();
  if (!token) throw new Error('Sign in to verify payment status.');
  const res = await fetch(`${getApiBaseUrl()}/api/payment/verify/${encodeURIComponent(txnid)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(extractApiError(data, res.status, 'Could not verify transaction with PayU.'));
  }
  return data;
}

export async function downloadPaymentReceiptPdf(txnid: string): Promise<void> {
  const token = getAuthToken();
  if (!token) throw new Error('Sign in to download payment receipts.');
  const res = await fetch(`${getApiBaseUrl()}/api/payment/receipt/${encodeURIComponent(txnid)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(extractApiError(err, res.status, 'Unable to download receipt.'));
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `TAXVA_Receipt_${txnid}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface PayUInitiateResponse {
  success: boolean;
  txnid: string;
  action_url: string;
  params: Record<string, string>;
  already_paid?: boolean;
  live?: boolean;
}

export async function initiatePayUCheckout(payload: PayUPaymentPayload): Promise<void> {
  const token = getAuthToken() || readClientStorage('nex_token');
  const ay = payload.assessmentYear || readClientStorage('taxva_selected_ay') || CURRENT_ASSESSMENT_YEAR;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (payload.idempotencyKey) {
    headers['X-Idempotency-Key'] = payload.idempotencyKey;
  }

  const response = await fetch(`${getApiBaseUrl()}/api/payment/initiate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      plan_id: payload.planId,
      assessment_year: ay,
      firstname: payload.firstname?.trim() || undefined,
      phone: payload.phone?.trim() || undefined,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(extractApiError(errorData, response.status, 'Unable to start PayU checkout.'));
  }

  const data: PayUInitiateResponse = await response.json();
  writeClientStorage('last_payment_txnid', data.txnid);

  // Create dynamic form and submit to PayU
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = data.action_url;
  form.style.display = 'none';

  for (const [key, value] of Object.entries(data.params)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = key;
    input.value = value ?? '';
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
}
