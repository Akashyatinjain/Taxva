'use client';

import { useRef, useState, type ReactNode } from 'react';
import { ChevronRight, ClipboardCheck, Download, FileText, GitCompareArrows } from 'lucide-react';
import { Alert, Badge } from '@/components/ui';
import { cn } from '@/lib/utils';
import { reconciliation, rupees, sales, totals } from './sample-data';
import { BRAND_NAME } from '@/lib/brand';

const steps = [
  { id: 'sales', form: 'GSTR-1', label: 'Sales summary', icon: FileText },
  { id: 'reconciliation', form: 'GSTR-2B', label: 'Purchase reconciliation', icon: GitCompareArrows },
  { id: 'review', form: 'GSTR-3B', label: 'Return review', icon: ClipboardCheck },
] as const;

const filters = ['All invoices', 'Needs review', 'Matched'] as const;
type Filter = (typeof filters)[number];

const reconciliationColumns = ['Invoice', 'Supplier', 'Books GST', 'GSTR-2B GST', 'Status'];
const valueCell = 'whitespace-nowrap text-right font-semibold tabular-nums text-[#092645]';

function DataTable({ columns, label, children }: { columns: string[]; label: string; children: ReactNode }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto rounded-lg border border-[#E2E8F0] focus-visible:outline-2 focus-visible:outline-[#092645]"
    >
      <table className="w-full text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3">
        <thead className="border-b border-[#E2E8F0] bg-[#F5F7FA] text-xs font-bold uppercase tracking-wider text-[#475569]">
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                className={cn(
                  'whitespace-nowrap',
                  column.endsWith('GST') || column === 'Taxable value' ? 'text-right' : undefined,
                )}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E2E8F0] bg-white">{children}</tbody>
      </table>
    </div>
  );
}

function downloadReport(rows: typeof reconciliation, filter: Filter) {
  const records = rows.map(({ invoice, supplier, tax, statementTax, status }) => [
    invoice,
    supplier,
    tax,
    statementTax ?? '',
    status,
  ]);
  const csv = [reconciliationColumns, ...records]
    .map((row) => row.map((value) => '"' + String(value).replaceAll('"', '""') + '"').join(','))
    .join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${BRAND_NAME.toLowerCase()}-sample-gstr-2b-${filter.toLowerCase().replaceAll(' ', '-')}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function GstWorkspace() {
  const [activeStep, setActiveStep] = useState<(typeof steps)[number]['id']>('reconciliation');
  const [filter, setFilter] = useState<Filter>('All invoices');
  const reconciliationButton = useRef<HTMLButtonElement>(null);
  const rows = reconciliation.filter(({ status }) =>
    filter === 'All invoices' || (filter === 'Matched' ? status === 'Matched' : status !== 'Matched'),
  );

  return (
    <div className="grid overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs lg:grid-cols-[260px_minmax(0,1fr)]">
      <div
        role="group"
        aria-label="GST workflow"
        className="grid gap-1.5 border-b border-[#E2E8F0] bg-[#F5F7FA] p-3 sm:grid-cols-3 lg:content-start lg:grid-cols-1 lg:border-r lg:border-b-0"
      >
        {steps.map(({ id, form, label, icon: Icon }) => {
          const active = activeStep === id;
          return (
            <button
              key={id}
              type="button"
              ref={id === 'reconciliation' ? reconciliationButton : undefined}
              aria-pressed={active}
              onClick={() => setActiveStep(id)}
              className={cn(
                'flex min-h-[54px] cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors',
                active
                  ? 'border-[#F58220] bg-[#FFF2E6] text-[#092645] shadow-2xs'
                  : 'border-transparent text-[#475569] hover:bg-white hover:text-[#092645]',
              )}
            >
              <Icon
                className={cn('h-4 w-4 shrink-0', active ? 'text-[#9A4A07]' : 'text-[#64748B]')}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block font-heading text-sm font-bold">{form}</span>
                <span className="block truncate text-xs text-[#475569]">{label}</span>
              </span>
              {active && <ChevronRight className="hidden h-4 w-4 shrink-0 text-[#9A4A07] lg:block" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      <div className="min-w-0 p-5 sm:p-6">
        {activeStep === 'sales' && (
          <section aria-labelledby="sales-title">
            <h3 id="sales-title" className="font-heading text-xl font-bold text-[#092645]">
              GSTR-1 sales summary
            </h3>
            <p className="mt-1 mb-5 text-sm text-[#475569]">
              {sales.length} sales invoices · {rupees(totals.sales)} in taxable sales
            </p>
            <DataTable columns={['Invoice', 'Customer', 'Taxable value', 'Output GST']} label="Sample GSTR-1 invoices">
              {sales.map(({ invoice, customer, taxable, tax }) => (
                <tr key={invoice}>
                  <td className="whitespace-nowrap font-semibold text-[#092645]">{invoice}</td>
                  <td className="text-[#475569]">{customer}</td>
                  <td className={valueCell}>{rupees(taxable)}</td>
                  <td className={valueCell}>{rupees(tax)}</td>
                </tr>
              ))}
            </DataTable>
          </section>
        )}

        {activeStep === 'reconciliation' && (
          <section aria-labelledby="reconciliation-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 id="reconciliation-title" className="font-heading text-xl font-bold text-[#092645]">
                  GSTR-2B reconciliation
                </h3>
                <p className="mt-1 text-sm text-[#475569]">
                  Compare purchase register invoices against the sample GSTR-2B statement.
                </p>
              </div>
              <button
                type="button"
                onClick={() => downloadReport(rows, filter)}
                className="btn-secondary min-h-[40px] px-3.5 py-2 text-xs"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            </div>

            <div className="my-4 flex flex-wrap items-center justify-between gap-2">
              <div role="group" aria-label="Invoice status filter" className="flex flex-wrap gap-2">
                {filters.map((option) => (
                  <button
                    type="button"
                    key={option}
                    aria-pressed={filter === option}
                    onClick={() => setFilter(option)}
                    className={cn(
                      'min-h-[36px] cursor-pointer rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors',
                      filter === option
                        ? 'border-[#092645] bg-[#092645] text-white'
                        : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F5F7FA]',
                    )}
                  >
                    {option}
                  </button>
                ))}
              </div>
              <span role="status" className="text-xs font-medium text-[#475569]">
                {rows.length} of {reconciliation.length} invoices
              </span>
            </div>

            <DataTable columns={reconciliationColumns} label="Sample GSTR-2B reconciliation results">
              {rows.map(({ invoice, supplier, tax, statementTax, status }) => (
                <tr key={invoice}>
                  <td className="whitespace-nowrap font-semibold text-[#092645]">{invoice}</td>
                  <td className="text-[#475569]">{supplier}</td>
                  <td className={valueCell}>{rupees(tax)}</td>
                  <td className={valueCell}>{statementTax === undefined ? '—' : rupees(statementTax)}</td>
                  <td>
                    <Badge variant={status === 'Matched' ? 'success' : 'warning'}>{status}</Badge>
                  </td>
                </tr>
              ))}
            </DataTable>
          </section>
        )}

        {activeStep === 'review' && (
          <section aria-labelledby="review-title">
            <h3 id="review-title" className="font-heading text-xl font-bold text-[#092645]">
              GSTR-3B review
            </h3>
            <p className="mt-1 text-sm text-[#475569]">
              Compare output GST and matched purchase GST from this sample period.
            </p>
            <dl className="mt-5 grid gap-4 sm:grid-cols-3">
              {[
                { label: 'Output GST', value: rupees(totals.outputTax) },
                { label: 'Matched purchase GST', value: rupees(totals.matchedTax) },
                { label: 'Invoices needing review', value: totals.reviewCount },
              ].map(({ label, value }) => (
                <div key={label} className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-4">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">{label}</dt>
                  <dd className="mt-1.5 font-heading text-2xl font-extrabold text-[#092645] tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-5">
              <Alert variant="warning" title="Eligibility check required">
                Matched purchase GST still requires an ITC eligibility review before claiming input tax credit.
              </Alert>
            </div>
            <button
              type="button"
              onClick={() => {
                setFilter('Needs review');
                setActiveStep('reconciliation');
                reconciliationButton.current?.focus();
              }}
              className="mt-5 inline-flex cursor-pointer items-center gap-1 text-sm font-bold text-[#092645] hover:underline"
            >
              <span>Review invoice discrepancies</span>
              <ChevronRight className="h-4 w-4 text-[#F58220]" aria-hidden="true" />
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
