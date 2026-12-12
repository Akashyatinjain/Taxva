'use client';

import { Accordion, type AccordionItemData } from '@/components/ui/Accordion';

const faqItems: AccordionItemData[] = [
  {
    id: 'ay-support',
    title: 'Which assessment years and tax regimes does TAXVA support?',
    content:
      'TAXVA supports Assessment Year 2026–27 (FY 2025–26, including Finance Act 2025 slabs and Section 87A rebate up to ₹12 lakh taxable income / ₹12.75 lakh salary) as well as AY 2025–26 (FY 2024–25) under both the New and Old Tax Regimes.',
  },
  {
    id: 'form16-upload',
    title: 'How many Form 16 PDFs can I upload, and what if I changed jobs?',
    content:
      'You can upload 1 to 5 unlocked Form 16 PDFs (up to 8 MB each) in a single batch. TAXVA verifies that all certificates belong to the same employee PAN, aggregates gross salary and TDS across unique employers, and lets you review and adjust every number before computation.',
  },
  {
    id: 'ai-privacy',
    title: 'How does TAXVA handle my Form 16 PDF and AI assistant messages?',
    content:
      'Rule-based PDF extraction runs locally on our server first. Only if a PDF is unreadable or incomplete and AI extraction is enabled may text be processed by Google Gemini. You can review and edit all extracted numbers on the Review screen, and you should never share PANs, OTPs, or passwords inside chat.',
  },
  {
    id: 'capital-gains',
    title: 'What happens if I have capital gains, mutual funds, or business income?',
    content:
      'Under CBDT rules, ITR-1 (Sahaj) only applies to resident individuals with total income up to ₹50 lakh and no capital gains or business profits. If capital gains or income above ₹50 lakh are detected, TAXVA flags ITR-1 ineligibility automatically and routes you to specialist ITR-2/3 quote options.',
  },
  {
    id: 'filing-options',
    title: 'How do direct e-filing and offline ITR-1 JSON export work?',
    content:
      'After reviewing your return and completing a verified filing-plan payment via PayU, eligible ITR-1 returns can download a validated draft ITR-1 JSON for offline upload on the Income Tax portal or use direct ERI submission and Aadhaar OTP e-verification where configured.',
  },
];

export function HomeFaq() {
  return <Accordion items={faqItems} defaultOpenId="ay-support" />;
}
