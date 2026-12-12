import { useStorageItem, writeClientStorage } from './format';

/**
 * Computes Indian Income Tax Assessment Year (AY) based on date.
 * If month >= April (4), AY starts in the current year.
 * Else (Jan-Mar), AY starts in the previous year.
 * e.g., Nov 2026 -> "2026-27"; Jan 2027 -> "2026-27"; Apr 2027 -> "2027-28"
 */
export function getCurrentAssessmentYear(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = d.getMonth() + 1; // 1-12
  const start = month >= 4 ? year : year - 1;
  const end = (start + 1) % 100;
  return `${start}-${end.toString().padStart(2, '0')}`;
}

export const CURRENT_ASSESSMENT_YEAR = getCurrentAssessmentYear();

export const SUPPORTED_ASSESSMENT_YEARS = ['2026-27', '2025-26'] as const;
export type SupportedAssessmentYear = (typeof SUPPORTED_ASSESSMENT_YEARS)[number];

export function assessmentYearToFinancialYear(ay: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec((ay || '').trim());
  if (!match) return '2025-26';
  const start = parseInt(match[1], 10) - 1;
  const end = (start + 1) % 100;
  return `${start}-${end.toString().padStart(2, '0')}`;
}

export function formatAssessmentYearLabel(ay: string): string {
  return `AY ${ay} (FY ${assessmentYearToFinancialYear(ay)})`;
}

export function useSelectedAssessmentYear(): [string, (nextAy: string) => void] {
  const stored = useStorageItem('taxva_selected_ay', CURRENT_ASSESSMENT_YEAR);
  const ay = (SUPPORTED_ASSESSMENT_YEARS as readonly string[]).includes(stored)
    ? stored
    : CURRENT_ASSESSMENT_YEAR;
  const setAy = (nextAy: string) => {
    if ((SUPPORTED_ASSESSMENT_YEARS as readonly string[]).includes(nextAy)) {
      writeClientStorage('taxva_selected_ay', nextAy);
    }
  };
  return [ay, setAy];
}
