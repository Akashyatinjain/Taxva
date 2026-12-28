'use client';

import { useCallback, useEffect, useState } from 'react';
import { CURRENT_ASSESSMENT_YEAR } from './assessmentYear';
import { getApiBaseUrl, getAuthToken } from './auth-client';
import { readClientStorage } from './format';
import { cachedPrivateJsonFetch, invalidatePrivateApiCache } from './request-cache';

export const WORKFLOW_UPDATED_EVENT = 'taxva-workflow-updated';

export type WorkflowStepState = {
  key: 'verify_pan' | 'upload' | 'review' | 'compare' | 'checkout' | 'export';
  label: string;
  href: string;
  status: 'completed' | 'needs_review' | 'pending' | 'locked';
  completed: boolean;
  needs_attention?: boolean;
  summary?: string;
};

export type WorkflowState = {
  assessment_year: string;
  financial_year: string;
  recommended_itr_form: string;
  pan: string | null;
  pan_verified: boolean;
  pan_verification_status: string;
  documents_count: number;
  has_financial_data: boolean;
  review_confirmed: boolean;
  computation_stale: boolean;
  selected_regime: 'old' | 'new' | null;
  recommended_regime: 'old' | 'new' | null;
  payment_verified: boolean;
  payment_txnid: string | null;
  test_payment_txnid: string | null;
  selected_plan_id: string | null;
  filing_status: string;
  ack_number: string | null;
  user_reported_ack: boolean;
  ready_for_export_and_filing: boolean;
  blockers: string[];
  steps: WorkflowStepState[];
};

export function notifyWorkflowUpdated(): void {
  invalidatePrivateApiCache('/api/');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(WORKFLOW_UPDATED_EVENT));
  }
}

export async function fetchWorkflowState(
  assessmentYear?: string,
  signal?: AbortSignal,
  forceRefresh = false,
): Promise<WorkflowState | null> {
  const token = getAuthToken();
  if (!token) return null;
  const ay = assessmentYear || readClientStorage('taxva_selected_ay') || CURRENT_ASSESSMENT_YEAR;
  const url = `${getApiBaseUrl()}/api/itr/workflow?assessment_year=${encodeURIComponent(ay)}`;
  return cachedPrivateJsonFetch<WorkflowState>(url, token, {
    ttlMs: 12_000,
    timeoutMs: 15_000,
    signal,
    forceRefresh,
  });
}

export function useWorkflowState(assessmentYearOverride?: string) {
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<{
    key: string;
    workflow: WorkflowState | null;
    error: string | null;
  }>();

  const ay = assessmentYearOverride || readClientStorage('taxva_selected_ay') || CURRENT_ASSESSMENT_YEAR;
  const loadKey = `${tick}:${ay}`;

  const refresh = useCallback(() => {
    invalidatePrivateApiCache('/api/itr/workflow');
    setTick((n) => n + 1);
  }, []);

  useEffect(() => {
    const onUpdate = () => setTick((n) => n + 1);
    window.addEventListener(WORKFLOW_UPDATED_EVENT, onUpdate);
    window.addEventListener('taxva-storage', onUpdate);
    return () => {
      window.removeEventListener(WORKFLOW_UPDATED_EVENT, onUpdate);
      window.removeEventListener('taxva-storage', onUpdate);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchWorkflowState(ay, controller.signal)
      .then((workflow) => {
        if (!controller.signal.aborted) {
          setState({ key: loadKey, workflow, error: null });
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setState({
            key: loadKey,
            workflow: null,
            error: err instanceof Error ? err.message : 'Unable to load filing workflow state.',
          });
        }
      });
    return () => controller.abort();
  }, [ay, loadKey]);

  const isLoading = state?.key !== loadKey;
  return {
    workflow: state?.workflow ?? null,
    error: state?.error ?? null,
    isLoading,
    refresh,
  };
}
