import type { StepItem } from '@/components/ui';

export const ITR_FILING_STEPS: ReadonlyArray<StepItem> = [
  { id: 'pan', label: 'Verify PAN', description: 'Identity & prefill', href: '/verify-pan' },
  { id: 'upload', label: 'Upload Form 16', description: 'Up to 5 PDFs', href: '/upload' },
  { id: 'review', label: 'Review Draft', description: 'Verify amounts', href: '/review' },
  { id: 'compare', label: 'Compare Regimes', description: 'Old vs New', href: '/compare' },
  { id: 'plan', label: 'Checkout', description: 'Plan & PayU', href: '/select-plan' },
  { id: 'export', label: 'File & Export', description: 'Submit or JSON', href: '/export' },
];
