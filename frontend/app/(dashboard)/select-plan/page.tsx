'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, Lock, ShieldCheck } from 'lucide-react';
import { CURRENT_ASSESSMENT_YEAR } from '@/lib/assessmentYear';
import { formatPrice, initiatePayUCheckout, usePaymentPlans } from '@/lib/payu';
import { hasCapitalGainsOrLosses, investmentQuoteHref } from '@/lib/filing-price';
import { ITR_FILING_STEPS } from '@/lib/filing-steps';
import { useStorageItem } from '@/lib/format';
import { Alert, Badge, Button, Card, PageHeader, Skeleton, Stepper } from '@/components/ui';

function PaymentOutcomeAlert() {
  const outcome = useSearchParams().get('payment');
  if (outcome === 'failed') {
    return (
      <Alert variant="error" title="Payment not completed">
        Your previous payment attempt failed or was cancelled. You can retry below.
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
  const { plans, error: priceError } = usePaymentPlans();
  const [withPlanning, setWithPlanning] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState<string>();
  const storedTaxJson = useStorageItem('parsedTaxData');

  const needsInvestmentQuote = (() => {
    if (!storedTaxJson) return false;
    try {
      const parsed = JSON.parse(storedTaxJson);
      return hasCapitalGainsOrLosses(parsed?.capital_gains);
    } catch {
      return false;
    }
  })();

  const planId = withPlanning ? 'salaried_with_planning' : 'salaried';
  const price = plans?.[planId];

  async function handleCheckout() {
    setIsProcessing(true);
    setPaymentError(undefined);
    try {
      await initiatePayUCheckout({ planId });
    } catch (error) {
      setPaymentError(error instanceof Error ? error.message : 'Unable to start checkout.');
      setIsProcessing(false);
    }
  }

  if (needsInvestmentQuote) {
    return (
      <div className="space-y-6 pb-16">
        <Stepper steps={ITR_FILING_STEPS} activeStepIndex={4} />
        <Card className="mx-auto max-w-xl space-y-5 p-6 sm:p-8">
          <Badge variant="warning">ITR-2 Scope Required</Badge>
          <h1 className="page-title">Investment filing requires a specialist quote</h1>
          <p className="text-sm leading-relaxed text-[#475569]">
            Your saved draft includes capital gains or losses. Self-service ITR-1 checkout cannot cover Schedule CG; review our Investments plan for statement-based pricing.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link href={investmentQuoteHref} className="btn-primary">
              <span>View Investment Plan</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href="/review" className="btn-secondary">
              Back to Review
            </Link>
          </div>
        </Card>
      </div>
    );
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
        title="ITR-1 Filing Checkout"
        subtitle={`Salaried individual filing access for AY ${CURRENT_ASSESSMENT_YEAR}, processed securely through PayU.`}
        actions={
          <Link href="/review" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Review</span>
          </Link>
        }
      />

      <Suspense fallback={null}>
        <PaymentOutcomeAlert />
      </Suspense>

      {(paymentError || priceError) && (
        <Alert variant="error" title="Checkout notice">
          {paymentError || priceError}
        </Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <Card className="space-y-5 p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
            <div>
              <h2 className="font-heading text-lg font-bold text-[#092645]">Selected Plan</h2>
              <p className="text-xs text-[#64748B]">Server-priced order with SHA-512 PayU verification</p>
            </div>
            <Badge variant="navy">AY {CURRENT_ASSESSMENT_YEAR}</Badge>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-4">
            <p className="font-heading text-base font-bold text-[#092645]">
              Salaried Individual (ITR-1 Sahaj)
            </p>
            <ul className="mt-3 space-y-2 text-xs text-[#475569] sm:text-sm">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-[#F58220]" aria-hidden="true" />
                <span>Unlocks validated draft ITR-1 JSON download &amp; submission actions</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-[#F58220]" aria-hidden="true" />
                <span>Includes server-verified payment receipt for AY {CURRENT_ASSESSMENT_YEAR}</span>
              </li>
            </ul>
          </div>

          {price && plans ? (
            <label className="flex min-h-[54px] cursor-pointer items-center gap-3 rounded-xl border border-[#F58220]/40 bg-[#FFF2E6] p-4 text-sm font-semibold text-[#092645] transition-colors hover:bg-[#FFF2E6]/80">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-[#F58220]"
                checked={withPlanning}
                disabled={isProcessing}
                onChange={(event) => setWithPlanning(event.target.checked)}
              />
              <div className="flex-1">
                <span>Include Tax Planning Add-on</span>
                <span className="block text-xs font-normal text-[#475569]">
                  Optional tax optimization coverage bundled at checkout
                </span>
              </div>
              <span className="font-mono font-bold text-[#092645] tabular-nums">
                +{formatPrice(plans.salaried_with_planning.addon)}
              </span>
            </label>
          ) : null}

          <div className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 text-xs text-[#475569]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#092645]" aria-hidden="true" />
            <p>
              Payments are submitted to PayU over HTTPS and verified on our backend callback via SHA-512 reverse hash and exact order amount checks before granting filing access.
            </p>
          </div>
        </Card>

        <Card className="space-y-5 p-6 lg:col-span-5">
          <h2 className="font-heading text-lg font-bold text-[#092645]">Order Summary</h2>

          {price && plans ? (
            <>
              <dl className="divide-y divide-[#E2E8F0] text-sm">
                <div className="flex justify-between py-2.5 text-[#475569]">
                  <dt>Filing plan base</dt>
                  <dd className="font-mono font-semibold text-[#092645] tabular-nums">{formatPrice(price.base)}</dd>
                </div>
                <div className="flex justify-between py-2.5 text-[#475569]">
                  <dt>Platform discount</dt>
                  <dd className="font-mono font-semibold text-[#15803D] tabular-nums">−{formatPrice(price.discount)}</dd>
                </div>
                {price.addon > 0 && (
                  <div className="flex justify-between py-2.5 text-[#475569]">
                    <dt>Tax planning add-on</dt>
                    <dd className="font-mono font-semibold text-[#092645] tabular-nums">{formatPrice(price.addon)}</dd>
                  </div>
                )}
                <div className="flex justify-between py-2.5 text-[#475569]">
                  <dt>GST (18%)</dt>
                  <dd className="font-mono font-semibold text-[#092645] tabular-nums">{formatPrice(price.gst)}</dd>
                </div>
                <div className="flex justify-between pt-4 font-heading text-lg font-extrabold text-[#092645]">
                  <dt>Total Payable</dt>
                  <dd className="font-mono tabular-nums">{formatPrice(price.total)}</dd>
                </div>
              </dl>

              <Button
                variant="primary"
                loading={isProcessing}
                loadingText="Opening PayU…"
                onClick={handleCheckout}
                className="w-full"
              >
                <span>Continue to PayU</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>

              <p className="flex items-center justify-center gap-1.5 text-center text-xs text-[#64748B]">
                <ShieldCheck className="h-4 w-4 text-[#092645]" aria-hidden="true" />
                <span>Verified PayU Gateway</span>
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
    </div>
  );
}
