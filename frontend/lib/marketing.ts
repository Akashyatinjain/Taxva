import { BRAND_NAME } from '@/lib/brand';

export const SUPPORT_EMAIL = 'support@taxva.in';

export function serviceInquiryHref(service: string) {
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`${BRAND_NAME} inquiry about ${service}`)}`;
}
