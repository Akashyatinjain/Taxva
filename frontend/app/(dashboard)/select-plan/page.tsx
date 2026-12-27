'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { formatAssessmentYearLabel, useSelectedAssessmentYear } from '@/lib/assessmentYear';
import { getAuthToken } from '@/lib/auth-client';
import {
  downloadPaymentReceiptPdf,
  fetchPaymentHistory,
  formatPrice,
  initiatePayUCheckout,
  type PaymentHistoryItem,
  type PaymentPlans,
  usePaymentPlans,
  verifyPayUTransaction,
} from '@/lib/payu';
import { hasCapitalGainsOrLosses, investmentQuoteHref } from '@/lib/filing-price';
import { ITR_FILING_STEPS } from '@/lib/filing-steps';
import { useStorageItem } from '@/lib/format';
import { notifyWorkflowUpdated, useWorkflowState } from '@/lib/workflow';
import { Alert, Badge, Button, Card, PageHeader, Skeleton, Stepper } from '@/components/ui';

function PaymentOutcomeAlert({
  onVerified,
}: {
  onVerified: () => void;
}) {
  const params = useSearchParams();
  const outcome = params.get('payment');
  const txnid = params.get('txnid');
  const [verifying, setVerifying] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState('');

  const handleManualVerify = async () => {
    if (!txnid) return;
    setVerifying(true);
    setVerifyMsg('');
    try {
      const res = await verifyPayUTransaction(txnid);
      setVerifyMsg(`PayU transaction ${txnid} status: ${String(res.status || 'checked')}`);
      notifyWorkflowUpdated();
      onVerified();
    } catch (err) {
      setVerifyMsg(err instanceof Error ? err.message : 'Unable to verify PayU status.');
    } finally {
      setVerifying(false);
    }
  };

  if (outcome === 'simulated') {
    return (
      <Alert
        variant="warning"
        title="Test-mode PayU payment completed (Sandbox)"
        action={
          txnid ? (
            <Button variant="secondary" size="sm" loading={verifying} onClick={() => void handleManualVerify()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Re-verify S2S</span>
            </Button>
          ) : undefined
        }
      >
        Transaction <strong>{txnid || 'N/A'}</strong> completed in PayU test/sandbox mode. Sandbox transactions do not unlock live government return submission or official exports.
        {verifyMsg && <span className="mt-1 block font-semibold">{verifyMsg}</span>}
      </Alert>
    );
  }
  if (outcome === 'success') {
    return (
      <Alert variant="success" title="Live PayU payment verified">
        Transaction <strong>{txnid || ''}</strong> succeeded. Proceed to File &amp; Export or download your GST receipt below.
      </Alert>
    );
  }
  if (outcome === 'failed' || outcome === 'cancelled') {
    return (
      <Alert
        variant="error"
        title="Payment not completed"
        action={
          txnid ? (
            <Button variant="secondary" size="sm" loading={verifying} onClick={() => void handleManualVerify()}>
              <span>Check Gateway Status</span>
            </Button>
          ) : undefined
        }
      >
        Your previous payment attempt failed or was cancelled. You can retry securely below.
        {verifyMsg && <span className="mt-1 block font-semibold">{verifyMsg}</span>}
      </Alert>
    );
  }
  if (outcome === 'error') {
    return (
      <Alert variant="error" title="Verification notice">
        We could not verify your payment signature. Confirm your PayU receipt before retrying.
      </Alert>
    );
  }
  return null;
}

export default function PayAndContinueFilingPage() {
  const [selectedAy] = useSelectedAssessmentYear();
  const { plans, error: priceError } = usePaymentPlans();
  const { workflow, refresh: refreshWorkflow } = useWorkflowState(selectedAy);

  const [selectedPlanKey, setSelectedPlanKey] = useState<'salaried' | 'salaried_with_planning' | 'expert'>('salaried');
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState<string>();
  const [history, setHistory] = useState<PaymentHistoryItem[]>([]);
  const [historyTick, setHistoryTick] = useState(0);
  const storedTaxJson = useStorageItem('parsedTaxData');
  const storedName = useStorageItem('verified_name', '');

  useEffect(() => {
    if (!getAuthToken()) return;
    let active = true;
    fetchPaymentHistory()
      .then((rows) => {
        if (active) setHistory(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [historyTick]);

  const needsInvestmentQuote = (() => {
    if (!storedTaxJson) return false;
    try {
      const parsed = JSON.parse(storedTaxJson);
      return hasCapitalGainsOrLosses(parsed?.capital_gains) || Number(parsed?.business_income || 0) > 0;
    } catch {
      return false;
    }
  })();

  const planId: keyof PaymentPlans = selectedPlanKey;
  const selectedPlanDetails = plans?.[planId];
  const salariedPrice =
    planId === 'salaried' || planId === 'salaried_with_planning' ? plans?.[planId] : undefined;

  async function handleCheckout() {
    setIsProcessing(true);
    setPaymentError(undefined);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `idem-${Date.now()}`;
      await initiatePayUCheckout({
        planId,
        assessmentYear: selectedAy,
        firstname: storedName && storedName !== 'Taxpayer' ? storedName.split(' ')[0] : undefined,
        idempotencyKey,
      });
    } catch (error) {
      setPaymentError(error instanceof Error ? error.message : 'Unable to start checkout.');
      setIsProcessing(false);
    }
  }

  return (
    <div className="space-y-6 pb-16">
      <Stepper steps={ITR_FILING_STEPS} activeStepIndex={4} />

      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Review', href: '/review' },
          { label: 'Checkout' },
        ]}
        title={`Plan & Checkout (${formatAssessmentYearLabel(selectedAy)})`}
        subtitle="Select a transparent TAXVA service tier. Service fees are strictly separate from any Income Tax payable to the Government."
        actions={
          <Link href="/review" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Review</span>
          </Link>
        }
      />

      <Suspense fallback={null}>
        <PaymentOutcomeAlert
          onVerified={() => {
            refreshWorkflow();
            setHistoryTick((n) => n + 1);
          }}
        />
      </Suspense>

      {workflow?.payment_verified && (
        <Alert
          variant="success"
          title="Filing entitlement active"
          action={
            <Link href="/export" className="btn-primary min-h-[36px] px-3 py-1.5 text-xs">
              <span>Go to File &amp; Export</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        >
          Your <strong>{workflow.selected_plan_id || 'filing'}</strong> plan is verified for AY {selectedAy} (Txn: {workflow.payment_txnid}). You can proceed directly to export or upgrade below if needed.
        </Alert>
      )}

      {needsInvestmentQuote && (
        <Alert
          variant="warning"
          title="ITR-2 / Capital Gains detected in draft"
          action={
            <Link href={investmentQuoteHref} className="btn-secondary min-h-[34px] px-3 text-xs">
              Investment Pricing Details
            </Link>
          }
        >
          Self-service ITR-1 plans do not include Schedule CG. Select the Expert CA plan below or review our Investments quote before filing.
        </Alert>
      )}

      {(paymentError || priceError) && (
        <Alert variant="error" title="Checkout notice">
          {paymentError || priceError}
        </Alert>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-12">
        <Card className="space-y-5 p-5 sm:p-6 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
            <div>
              <h2 className="font-heading text-lg font-bold text-[#092645]">Select Service Tier</h2>
              <p className="text-xs text-[#64748B]">Server-priced order with SHA-512 PayU signature verification</p>
            </div>
            <Badge variant="navy">AY {selectedAy}</Badge>
          </div>

          <div className="space-y-3">
            {[
              {
                id: 'salaried' as const,
                title: 'Salaried Individual (ITR-1 Sahaj)',
                desc: 'Full Form 16 review, ITR-1 draft JSON export, ERI submission & Aadhaar e-verification.',
                total: plans?.salaried.total,
                disabled: needsInvestmentQuote,
              },
              {
                id: 'salaried_with_planning' as const,
                title: 'Salaried ITR-1 + Tax Optimization Review',
                desc: 'Includes full ITR-1 filing plus next-year Old vs New deduction planning analysis.',
                total: plans?.salaried_with_planning.total,
                disabled: needsInvestmentQuote,
              },
              {
                id: 'expert' as const,
                title: 'Expert CA Assisted Filing (ITR-1 / ITR-2 / Complex)',
                desc: 'Dedicated Chartered Accountant review for salary, capital gains, or multi-source returns.',
                total: plans?.expert.total,
                disabled: false,
              },
            ].map((tier) => {
              const active = selectedPlanKey === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  disabled={tier.disabled || isProcessing}
                  onClick={() => setSelectedPlanKey(tier.id)}
                  className={`flex w-full cursor-pointer items-start justify-between gap-3 rounded-xl border p-4 text-left transition-colors ${
                    active
                      ? 'border-2 border-[#092645] bg-[#FFF2E6]/50'
                      : 'border-[#E2E8F0] bg-[#F5F7FA] hover:border-[#CBD5E1]'
                  } ${tier.disabled ? 'cursor-not-allowed opacity-50' : ''}`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-heading text-sm font-bold text-[#092645]">{tier.title}</span>
                      {active && <Check className="h-4 w-4 text-[#F58220]" aria-hidden="true" />}
                    </div>
                    <p className="text-xs text-[#475569]">{tier.desc}</p>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-extrabold text-[#092645] tabular-nums">
                    {tier.total !== undefined ? formatPrice(tier.total) : '…'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 text-xs text-[#475569]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#092645]" aria-hidden="true" />
            <p>
              Orders are priced strictly on the backend and submitted over HTTPS to PayU. Callbacks are verified via SHA-512 reverse hash and server-to-server status verification. We never store raw card details or CVVs.
            </p>
          </div>
        </Card>

        <Card className="space-y-5 p-5 sm:p-6 xl:col-span-5">
          <h2 className="font-heading text-lg font-bold text-[#092645]">Order Summary</h2>

          {selectedPlanDetails && plans ? (
            <>
              <dl className="divide-y divide-[#E2E8F0] text-sm">
                <div className="flex justify-between py-2.5 text-[#475569]">
                  <dt>Plan selected</dt>
                  <dd className="font-semibold text-[#092645]">{selectedPlanKey.replace(/_/g, ' ')}</dd>
                </div>
                {salariedPrice ? (
                  <>
                    <div className="flex justify-between py-2.5 text-[#475569]">
                      <dt>Filing plan base</dt>
                      <dd className="font-mono font-semibold text-[#092645] tabular-nums">{formatPrice(salariedPrice.base)}</dd>
                    </div>
                    <div className="flex justify-between py-2.5 text-[#475569]">
                      <dt>Platform discount</dt>
                      <dd className="font-mono font-semibold text-[#15803D] tabular-nums">−{formatPrice(salariedPrice.discount)}</dd>
                    </div>
                    {salariedPrice.addon > 0 && (
                      <div className="flex justify-between py-2.5 text-[#475569]">
                        <dt>Tax planning add-on</dt>
                        <dd className="font-mono font-semibold text-[#092645] tabular-nums">{formatPrice(salariedPrice.addon)}</dd>
                      </div>
                    )}
                    <div className="flex justify-between py-2.5 text-[#475569]">
                      <dt>GST (18%)</dt>
                      <dd className="font-mono font-semibold text-[#092645] tabular-nums">{formatPrice(salariedPrice.gst)}</dd>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between py-2.5 text-[#475569]">
                    <dt>Specialist CA Package (incl. 18% GST)</dt>
                    <dd className="font-mono font-semibold text-[#092645] tabular-nums">
                      {formatPrice(selectedPlanDetails.total)}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between pt-4 font-heading text-lg font-extrabold text-[#092645]">
                  <dt>Total Payable</dt>
                  <dd className="font-mono tabular-nums">{formatPrice(selectedPlanDetails.total)}</dd>
                </div>
              </dl>

              <Button
                variant="primary"
                loading={isProcessing}
                loadingText="Opening PayU…"
                onClick={handleCheckout}
                className="w-full"
              >
                <span>Continue to PayU Checkout</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>

              <p className="flex items-center justify-center gap-1.5 text-center text-xs text-[#64748B]">
                <ShieldCheck className="h-4 w-4 text-[#092645]" aria-hidden="true" />
                <span>Verified PayU Gateway · Platform Service Fee Only</span>
              </p>
            </>
          ) : !priceError ? (
            <div role="status" className="space-y-3">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : null}
        </Card>
      </div>

      {/* Payment Transaction & GST Receipt History */}
      {history.length > 0 && (
        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-heading text-lg font-bold text-[#092645]">Payment History &amp; Receipts</h2>
              <p className="text-xs text-[#64748B]">Server-recorded checkout transactions for your account.</p>
            </div>
            <Badge variant="navy">{history.length} transaction(s)</Badge>
          </div>
          <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
            <table className="w-full text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F5F7FA] text-xs font-bold uppercase tracking-wider text-[#475569]">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3 text-left">Transaction ID</th>
                  <th className="whitespace-nowrap px-4 py-3 text-left">Plan / AY</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Amount</th>
                  <th className="whitespace-nowrap px-4 py-3 text-left">Status</th>
                  <th className="whitespace-nowrap px-4 py-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {history.map((item) => (
                  <tr key={item.txnid}>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#092645]">{item.txnid}</td>
                    <td className="px-4 py-3 text-xs text-[#475569]">
                      <span className="font-semibold text-[#092645]">{item.plan_id || 'Filing Plan'}</span>
                      {item.assessment_year && <span className="ml-1.5">({item.assessment_year})</span>}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{formatPrice(item.amount)}</td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          item.status === 'success' && item.live
                            ? 'success'
                            : item.status === 'simulated'
                            ? 'warning'
                            : item.status === 'pending'
                            ? 'navy'
                            : 'error'
                        }
                      >
                        {item.status === 'simulated' ? 'Test Mode (Simulated)' : item.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {item.status === 'success' || item.status === 'simulated' ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void downloadPaymentReceiptPdf(item.txnid)}
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Receipt PDF</span>
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void verifyPayUTransaction(item.txnid).then(() => setHistoryTick((n) => n + 1))}
                        >
                          Verify Status
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
