// Sends the quote and contact forms, and hands the result to the thank-you page.
import { getAttribution, track } from './track';

const KEY_STORE = 'zet:inquiry-key';
const LAST_KEY = 'zet:last-inquiry';

/** One key per attempt, so a double-click or a retry after a dropped connection never makes two leads. */
export function idemKey() {
  try {
    const k = sessionStorage.getItem(KEY_STORE);
    if (k) return k;
    const n = (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9-]/g, '');
    sessionStorage.setItem(KEY_STORE, n);
    return n;
  } catch { return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`; }
}

/** What the thank-you page shows. Kept in this tab only, never sent anywhere. */
export interface LastInquiry {
  reference: string; formType: 'quote' | 'contact' | 'quick'; name: string; eventType: string; guests: number;
  eventDate?: string; area?: string; packageName?: string; pricePerHead?: number; estimatedAmount?: number;
  dishes?: string[]; message?: string; email?: string; emailSent?: boolean;
}

export function saveLastInquiry(d: LastInquiry) {
  try { sessionStorage.setItem(LAST_KEY, JSON.stringify(d)); } catch { /* private mode */ }
}
export function loadLastInquiry(): LastInquiry | null {
  try { return JSON.parse(sessionStorage.getItem(LAST_KEY) || 'null'); } catch { return null; }
}

export type FieldErrors = Record<string, string>;
export type SubmitResult =
  | { ok: true; reference: string; estimatedAmount?: number; packageName?: string; pricePerHead?: number; emailSent?: boolean }
  | { ok: false; error: string; fieldErrors: FieldErrors };

export async function submitInquiry(body: Record<string, unknown>, startedAt: number): Promise<SubmitResult> {
  const a = getAttribution();
  const payload = {
    ...body,
    utmSource: a.utmSource, utmMedium: a.utmMedium, utmCampaign: a.utmCampaign, utmTerm: a.utmTerm, utmContent: a.utmContent,
    referrer: a.referrer, landingPage: a.landingPage, formPage: location.pathname,
    idempotencyKey: idemKey(), startedAt,
  };
  try {
    const res = await fetch('/api/inquiries', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return { ok: false, error: data.error ?? 'We could not send your request. Please try again.', fieldErrors: data.fieldErrors ?? {} };
    try { sessionStorage.removeItem(KEY_STORE); } catch { /* ignore */ }
    track('inquiry_submitted', { packageSlug: body.packageSlug as string | undefined, guests: body.guests as number, value: data.estimatedAmount ?? undefined, leadReference: data.reference, target: String(body.formType ?? 'quote') });
    return { ok: true, reference: data.reference, estimatedAmount: data.estimatedAmount ?? undefined, packageName: data.packageName, pricePerHead: data.pricePerHead, emailSent: data.emailSent };
  } catch {
    return { ok: false, error: 'Your connection dropped before the request was sent. Please try again; you will not get a duplicate.', fieldErrors: {} };
  }
}


/** Posts one step of the home page quick quote. */
export async function postStep(path: '/api/inquiries/start' | '/api/inquiries/progress', body: Record<string, unknown>): Promise<{ ok: true; reference: string; token?: string } | { ok: false; error: string; fieldErrors: FieldErrors; status: number }> {
  try {
    const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return { ok: false, error: data.error ?? 'We could not save that. Please try again.', fieldErrors: data.fieldErrors ?? {}, status: res.status };
    return { ok: true, reference: data.reference, token: data.token };
  } catch {
    return { ok: false, error: 'Your connection dropped. Please try again.', fieldErrors: {}, status: 0 };
  }
}

export function attributionFields() {
  const a = getAttribution();
  return { utmSource: a.utmSource, utmMedium: a.utmMedium, utmCampaign: a.utmCampaign, utmTerm: a.utmTerm, utmContent: a.utmContent, referrer: a.referrer, landingPage: a.landingPage, formPage: location.pathname };
}
