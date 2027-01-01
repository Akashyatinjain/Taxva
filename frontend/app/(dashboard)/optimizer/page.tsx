'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, RefreshCw, TrendingUp } from 'lucide-react';
import { Alert, Badge, Button, Card, FormField, Input, PageHeader, ProgressBar } from '@/components/ui';
import { formatAssessmentYearLabel, useSelectedAssessmentYear } from '@/lib/assessmentYear';
import { extractApiError, getApiBaseUrl, getAuthToken } from '@/lib/auth-client';
import { formatINR } from '@/lib/format';
import { notifyWorkflowUpdated } from '@/lib/workflow';

type ProvisionItem = {
  key: string;
  section: string;
  title: string;
  regime_eligibility: string;
  limit: number;
  claimed: number;
  unused: number;
  documents_required: string;
};

type SimulationResponse = {
  assessment_year: string;
  active_regime: 'old' | 'new';
  baseline: {
    old_regime: { total_tax: number; deductions_80c: number; deductions_80d: number; nps_80ccd1b: number; home_loan_interest: number };
    new_regime: { total_tax: number };
    recommendation: { regime: 'old' | 'new'; best_tax: number; savings: number };
  };
  simulated: {
    old_regime: { total_tax: number };
    new_regime: { total_tax: number };
    recommendation: { regime: 'old' | 'new'; best_tax: number; savings: number };
  };
  savings_under_active_regime: number;
  savings_under_best_regime: number;
  recommended_regime_after_simulation: 'old' | 'new';
  provisions: ProvisionItem[];
  hypothetical_only: boolean;
};

export default function OptimizerPage() {
  const [selectedAy] = useSelectedAssessmentYear();
  const [simInputs, setSimInputs] = useState({
    additional_80c: 0,
    additional_80d: 0,
    additional_nps_80ccd1b: 0,
    additional_employer_nps_80ccd2: 0,
    additional_hra_exemption: 0,
    additional_home_loan_interest: 0,
  });
  const [simData, setSimData] = useState<SimulationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const [applyMsg, setApplyMsg] = useState('');

  const runSimulation = async (inputs: typeof simInputs) => {
    const token = getAuthToken();
    if (!token) {
      setError('Sign in and save your income draft to run personalized tax simulations.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/tax/simulate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          assessment_year: selectedAy,
          ...inputs,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractApiError(data, res.status, 'Could not run optimization simulation.'));
      }
      setSimData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to simulate tax savings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    const controller = new AbortController();
    fetch(`${getApiBaseUrl()}/api/tax/simulate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        assessment_year: selectedAy,
        additional_80c: 0,
        additional_80d: 0,
        additional_nps_80ccd1b: 0,
        additional_employer_nps_80ccd2: 0,
        additional_hra_exemption: 0,
        additional_home_loan_interest: 0,
      }),
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setError(extractApiError(data, res.status, 'Could not load tax optimizer simulation.'));
          return;
        }
        setSimData(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [selectedAy]);

  const hasHypotheticalAdditions = Object.values(simInputs).some((v) => v > 0);

  const handleApplyToReturn = async () => {
    if (!simData || !hasHypotheticalAdditions) return;
    setApplying(true);
    setApplyMsg('');
    setError('');
    try {
      const token = getAuthToken();
      if (!token) throw new Error('Sign in required.');
      const profileRes = await fetch(`${getApiBaseUrl()}/api/profile`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const current = await profileRes.json();
      const updated = {
        assessment_year: selectedAy,
        deductions_80c: Number(current.deductions_80c || 0) + simInputs.additional_80c,
        deductions_80d: Number(current.deductions_80d || 0) + simInputs.additional_80d,
        nps_80ccd1b: Number(current.nps_80ccd1b || 0) + simInputs.additional_nps_80ccd1b,
        employer_nps_80ccd2: Number(current.employer_nps_80ccd2 || 0) + simInputs.additional_employer_nps_80ccd2,
        salary_exemptions: Number(current.salary_exemptions || 0) + simInputs.additional_hra_exemption,
        home_loan_interest: Number(current.home_loan_interest || 0) + simInputs.additional_home_loan_interest,
      };
      const saveRes = await fetch(`${getApiBaseUrl()}/api/profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(updated),
      });
      const saveJson = await saveRes.json().catch(() => null);
      if (!saveRes.ok) {
        throw new Error(extractApiError(saveJson, saveRes.status, 'Could not apply additions to return.'));
      }
      setSimInputs({
        additional_80c: 0,
        additional_80d: 0,
        additional_nps_80ccd1b: 0,
        additional_employer_nps_80ccd2: 0,
        additional_hra_exemption: 0,
        additional_home_loan_interest: 0,
      });
      setApplyMsg('Confirmed deductions saved to your active return draft.');
      notifyWorkflowUpdated();
      await runSimulation({
        additional_80c: 0,
        additional_80d: 0,
        additional_nps_80ccd1b: 0,
        additional_employer_nps_80ccd2: 0,
        additional_hra_exemption: 0,
        additional_home_loan_interest: 0,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save confirmed deductions.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Tax Optimizer' }]}
        title={`Tax Optimizer (${formatAssessmentYearLabel(selectedAy)})`}
        subtitle="Simulate eligible deductions against your saved profile using our deterministic tax calculation engine."
        actions={
          <Link href="/compare" className="btn-secondary">
            <span>Compare Regimes</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        }
      />

      {error && <Alert variant="error">{error}</Alert>}
      {applyMsg && <Alert variant="success">{applyMsg}</Alert>}

      {simData && (
        <div className="flex flex-col justify-between gap-6 rounded-xl border border-[#153B60] bg-[#092645] bg-grid-navy p-6 text-white sm:flex-row sm:items-center sm:p-7">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#F58220] text-[#092645]">
              <TrendingUp className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#FFA654]">
                Scenario Simulator · {(simData.active_regime || 'new').toUpperCase()} Active Regime
              </p>
              <h2 className="mt-1 font-heading text-xl font-bold sm:text-2xl">
                {hasHypotheticalAdditions
                  ? `Hypothetical tax saving: ${formatINR(simData.savings_under_active_regime)} (Old) / ${formatINR(
                      Math.max(0, simData.baseline.new_regime.total_tax - simData.simulated.new_regime.total_tax),
                    )} (New)`
                  : `Current best tax: ${formatINR(simData.baseline?.recommendation?.best_tax ?? 0)} (${(simData.baseline?.recommendation?.regime || 'new').toUpperCase()})`}
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                Hypothetical entries do NOT modify your filed draft unless you click Confirm &amp; Apply below.
              </p>
            </div>
          </div>

          <div className="shrink-0 rounded-lg border border-white/15 bg-[#153B60] px-4 py-3 text-left sm:text-right">
            <span className="block text-[11px] text-slate-300">Simulated Optimal Tax</span>
            <span className="font-heading text-xl font-extrabold tabular-nums">
              {formatINR(simData.simulated?.recommendation?.best_tax ?? 0)}
            </span>
            <span className="block text-[11px] text-[#FFA654]">
              {(simData.recommended_regime_after_simulation || 'new').toUpperCase()} Regime recommended
            </span>
          </div>
        </div>
      )}

      {/* Interactive Scenario Controls */}
      <Card accent="navy" className="space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
          <div>
            <h2 className="font-heading text-lg font-bold text-[#092645]">Interactive Tax-Saving Scenario Simulator</h2>
            <p className="text-xs text-[#64748B]">Enter hypothetical extra investments to recalculate exact tax impact.</p>
          </div>
          <Badge variant="orange">Hypothetical Preview Only</Badge>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Extra Section 80C (ELSS/PPF) ₹" htmlFor="sim-80c" hint="Old Regime (max ₹1,50,000 total)">
            <Input
              id="sim-80c"
              type="number"
              min="0"
              value={simInputs.additional_80c || ''}
              placeholder="0"
              onChange={(e) => setSimInputs({ ...simInputs, additional_80c: Math.max(0, Number(e.target.value) || 0) })}
            />
          </FormField>
          <FormField label="Extra Section 80D (Health Ins.) ₹" htmlFor="sim-80d" hint="Old Regime">
            <Input
              id="sim-80d"
              type="number"
              min="0"
              value={simInputs.additional_80d || ''}
              placeholder="0"
              onChange={(e) => setSimInputs({ ...simInputs, additional_80d: Math.max(0, Number(e.target.value) || 0) })}
            />
          </FormField>
          <FormField label="Extra NPS Sec 80CCD(1B) ₹" htmlFor="sim-nps" hint="Old Regime (max ₹50,000)">
            <Input
              id="sim-nps"
              type="number"
              min="0"
              value={simInputs.additional_nps_80ccd1b || ''}
              placeholder="0"
              onChange={(e) => setSimInputs({ ...simInputs, additional_nps_80ccd1b: Math.max(0, Number(e.target.value) || 0) })}
            />
          </FormField>
          <FormField label="Employer NPS Sec 80CCD(2) ₹" htmlFor="sim-nps2" hint="Eligible in BOTH Old & New">
            <Input
              id="sim-nps2"
              type="number"
              min="0"
              value={simInputs.additional_employer_nps_80ccd2 || ''}
              placeholder="0"
              onChange={(e) =>
                setSimInputs({ ...simInputs, additional_employer_nps_80ccd2: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </FormField>
          <FormField label="Additional HRA Exemption ₹" htmlFor="sim-hra" hint="Old Regime u/s 10(13A)">
            <Input
              id="sim-hra"
              type="number"
              min="0"
              value={simInputs.additional_hra_exemption || ''}
              placeholder="0"
              onChange={(e) =>
                setSimInputs({ ...simInputs, additional_hra_exemption: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </FormField>
          <FormField label="Additional Home Loan Int. 24(b) ₹" htmlFor="sim-hli" hint="Old Regime (max ₹2,00,000)">
            <Input
              id="sim-hli"
              type="number"
              min="0"
              value={simInputs.additional_home_loan_interest || ''}
              placeholder="0"
              onChange={(e) =>
                setSimInputs({ ...simInputs, additional_home_loan_interest: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </FormField>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" loading={loading} onClick={() => void runSimulation(simInputs)}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Recalculate Scenario</span>
            </Button>
            {hasHypotheticalAdditions && (
              <Button
                variant="secondary"
                onClick={() => {
                  const zero = {
                    additional_80c: 0,
                    additional_80d: 0,
                    additional_nps_80ccd1b: 0,
                    additional_employer_nps_80ccd2: 0,
                    additional_hra_exemption: 0,
                    additional_home_loan_interest: 0,
                  };
                  setSimInputs(zero);
                  void runSimulation(zero);
                }}
              >
                Reset What-If
              </Button>
            )}
          </div>

          {hasHypotheticalAdditions && simData && (
            <Button variant="navy" loading={applying} onClick={() => void handleApplyToReturn()}>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Confirm &amp; Apply Actual Additions to Return</span>
            </Button>
          )}
        </div>
      </Card>

      {/* Provision Utilization Breakdown */}
      {simData && (
        <div className="grid gap-5 md:grid-cols-2">
          {simData.provisions.map((item) => {
            const pct = item.limit > 0 ? Math.min(100, Math.round((item.claimed / item.limit) * 100)) : 0;
            return (
              <Card key={item.key} className="flex flex-col justify-between p-6">
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <Badge variant={item.unused === 0 ? 'success' : 'orange'}>{item.section}</Badge>
                    <span className="font-mono text-xs font-bold text-[#092645] tabular-nums">
                      {formatINR(item.claimed)} / {formatINR(item.limit)}
                    </span>
                  </div>
                  <h3 className="mt-3 font-heading text-lg font-bold text-[#092645]">{item.title}</h3>
                  <p className="mt-1 text-xs font-semibold text-[#64748B]">Eligibility: {item.regime_eligibility}</p>
                  <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                    <strong>Unused headroom:</strong> {formatINR(item.unused)} ·{' '}
                    <strong>Supporting proof:</strong> {item.documents_required}
                  </p>
                </div>

                <div className="mt-5 border-t border-[#E2E8F0] pt-4">
                  <div className="mb-1.5 flex justify-between text-xs font-semibold text-[#475569]">
                    <span>Cap Utilization</span>
                    <span className="tabular-nums">{pct}%</span>
                  </div>
                  <ProgressBar value={pct} label={`${item.title} utilization`} tone="orange" />
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E8F0] pt-5">
        <Link href="/review" className="text-sm font-semibold text-[#092645] hover:underline">
          ← Back to Return Review
        </Link>
        <div className="flex flex-wrap gap-3">
          <Link href="/chat" className="btn-secondary">
            Ask AI About Deductions
          </Link>
          <Link href="/compare" className="btn-primary">
            <span>Compare Regimes</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
