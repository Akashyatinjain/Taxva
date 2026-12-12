import { CURRENT_ASSESSMENT_YEAR } from './assessmentYear';
import { getApiBaseUrl, getAuthToken } from './auth-client';
import { readClientStorage } from './format';

export type FilingStatus = {
  status: string;
  acknowledgement_number: string | null;
  date_of_filing: string | null;
  verification_deadline: string | null;
  simulated: boolean;
  user_reported_ack?: boolean;
};

export async function fetchFilingStatus(
  signal: AbortSignal,
  assessmentYear?: string,
): Promise<FilingStatus> {
  const apiUrl = getApiBaseUrl();
  const token = getAuthToken();
  if (!token) throw new Error('Sign in to check filing status.');
  const ay = assessmentYear || readClientStorage('taxva_selected_ay') || CURRENT_ASSESSMENT_YEAR;
  const res = await fetch(`${apiUrl}/api/itr/status?assessment_year=${encodeURIComponent(ay)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Could not check filing status.');
  return res.json();
}
