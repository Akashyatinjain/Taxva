'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowLeft, ExternalLink, FileText } from 'lucide-react';
import { CURRENT_ASSESSMENT_YEAR } from '@/lib/assessmentYear';
import { fetchFilingStatus, type FilingStatus } from '@/lib/filing-status';
import { Alert, Badge, Card, PageHeader } from '@/components/ui';

export default function RefundPage() {
  const [filing, setFiling] = useState<FilingStatus | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchFilingStatus(controller.signal)
      .then((status) => {
        if (!controller.signal.aborted) setFiling(status);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Refund Status' }]}
        title="Income Tax Refund Status"
        subtitle={`Verify official CPC processing and refund status for AY ${CURRENT_ASSESSMENT_YEAR}.`}
        actions={
          <Link href="/dashboard" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
        }
      />

      <Card className="space-y-6 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-5">
          <div className="flex items-start gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#FFF2E6] text-[#9A4A07]">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-heading text-lg font-bold text-[#092645]">Official Refund Tracking</h2>
              <p className="mt-1 text-sm text-[#475569]">
                Once your return is submitted and e-verified, refund processing and bank credit updates are published directly by the Income Tax Department.
              </p>
            </div>
          </div>
          {filing && (
            <Badge variant={filing.status === 'verified' ? 'success' : 'navy'}>
              Current status: {filing.status}
            </Badge>
          )}
        </div>

        {filing?.acknowledgement_number && (
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-4 text-sm">
            <span className="block text-xs text-[#64748B]">Saved Acknowledgement Number</span>
            <span className="mt-0.5 block font-mono font-bold text-[#092645]">{filing.acknowledgement_number}</span>
          </div>
        )}

        <Alert variant="info" title="Official verification required">
          TAXVA never fabricates CPC Bengaluru refund timelines. Use your PAN and Acknowledgement Number on the Income Tax e-Filing portal for live refund updates.
        </Alert>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href="https://www.incometax.gov.in/iec/foportal/"
            target="_blank"
            rel="noreferrer"
            className="btn-primary"
          >
            <span>Open Income Tax Portal</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
          <Link href="/export" className="btn-secondary">
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>View Filing Status &amp; Receipt</span>
          </Link>
        </div>
      </Card>
    </div>
  );
}
