export const LEAD_STATUSES = ['New', 'Contacted', 'Follow-up Required', 'Quotation Sent', 'Negotiating', 'Confirmed', 'Lost', 'Cancelled'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const BOOKING_STATUSES = ['Confirmed', 'Tentative', 'Completed', 'Cancelled'] as const;
export const PAYMENT_STATUSES = ['Unpaid', 'Partially Paid', 'Paid', 'Refunded'] as const;
export const PAYMENT_METHODS = ['Cash', 'Bank Transfer', 'JazzCash', 'Easypaisa', 'Cheque', 'Other'] as const;

export const LEAD_SOURCES = ['Facebook', 'Instagram', 'TikTok', 'Google', 'Direct', 'Referral', 'WhatsApp', 'Phone', 'Other'] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const CONTACT_METHODS = ['WhatsApp', 'Phone call', 'Email'] as const;

export const GALLERY_CATEGORIES = ['Buffet Setup', 'Food Presentation', 'Weddings', 'Corporate Events', 'Birthday Parties', 'Behind the Scenes'] as const;

export const ANALYTICS_EVENTS = [
  'page_view', 'package_view', 'package_compare', 'calculator_used', 'custom_menu_started', 'custom_menu_completed',
  'whatsapp_click', 'phone_click', 'inquiry_started', 'inquiry_submitted', 'package_download', 'package_share', 'quick_quote_started',
] as const;
export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

/** Work out where a visitor came from, using UTM tags first and the referrer second. */
export function detectSource(utmSource?: string | null, referrer?: string | null, utmMedium?: string | null): LeadSource {
  const s = `${utmSource || ''} ${utmMedium || ''}`.toLowerCase();
  const r = (referrer || '').toLowerCase();
  const test = (k: string) => s.includes(k) || r.includes(k);
  if (test('instagram') || s.includes(' ig') || s.startsWith('ig')) return 'Instagram';
  if (test('facebook') || test('fb.') || s.startsWith('fb') || r.includes('m.facebook')) return 'Facebook';
  if (test('tiktok')) return 'TikTok';
  if (test('google') || s.includes('gclid')) return 'Google';
  if (s.includes('whatsapp') || r.includes('whatsapp')) return 'WhatsApp';
  if (s.trim()) return 'Other';
  if (r && !r.includes('zauqetaqreeb')) return 'Referral';
  return 'Direct';
}
