// Anonymous intent tracking. Never send names, phone numbers or emails from here.
import type { AnalyticsEventName } from '../shared/constants';

declare global {
  interface Window { gtag?: (...a: unknown[]) => void; fbq?: (...a: unknown[]) => void; dataLayer?: unknown[] }
}

const ATTR_KEY = 'zet:attr';
const SID_KEY = 'zet:sid';

export interface Attribution { utmSource?: string; utmMedium?: string; utmCampaign?: string; utmTerm?: string; utmContent?: string; referrer?: string; landingPage?: string }

function safeStorage(kind: 'local' | 'session') {
  try { return kind === 'local' ? window.localStorage : window.sessionStorage; } catch { return null; }
}

/** First-touch attribution, refreshed when a new campaign link is used. */
export function captureAttribution(): Attribution {
  const ls = safeStorage('local');
  const params = new URLSearchParams(location.search);
  const fromUrl: Attribution = {
    utmSource: params.get('utm_source') || (params.get('fbclid') ? 'facebook' : params.get('gclid') ? 'google' : params.get('ttclid') ? 'tiktok' : undefined) || undefined,
    utmMedium: params.get('utm_medium') || undefined,
    utmCampaign: params.get('utm_campaign') || undefined,
    utmTerm: params.get('utm_term') || undefined,
    utmContent: params.get('utm_content') || undefined,
  };
  const externalRef = document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer.slice(0, 480) : undefined;
  let stored: Attribution = {};
  try { stored = JSON.parse(ls?.getItem(ATTR_KEY) || '{}'); } catch { stored = {}; }
  if (fromUrl.utmSource || (!stored.landingPage)) {
    stored = { ...fromUrl, referrer: externalRef ?? stored.referrer, landingPage: (location.pathname + location.search).slice(0, 480) };
    ls?.setItem(ATTR_KEY, JSON.stringify(stored));
  }
  return stored;
}

export function getAttribution(): Attribution {
  try { return JSON.parse(safeStorage('local')?.getItem(ATTR_KEY) || '{}'); } catch { return {}; }
}

function sessionId() {
  const ss = safeStorage('session');
  let id = ss?.getItem(SID_KEY);
  if (!id) { id = crypto.randomUUID?.() ?? String(Math.random()).slice(2); ss?.setItem(SID_KEY, id); }
  return id;
}

export interface TrackData { packageSlug?: string; guests?: number; value?: number; leadReference?: string; target?: string }

export function track(name: AnalyticsEventName, data: TrackData = {}) {
  try {
    const a = getAttribution();
    const payload = JSON.stringify({ name, page: location.pathname, sessionId: sessionId(), referrer: a.referrer, utmSource: a.utmSource, utmMedium: a.utmMedium, utmCampaign: a.utmCampaign, ...data });
    const blob = new Blob([payload], { type: 'application/json' });
    if (!navigator.sendBeacon?.('/api/track', blob)) {
      fetch('/api/track', { method: 'POST', body: payload, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {});
    }
    const params: Record<string, unknown> = {};
    if (data.packageSlug) params.package = data.packageSlug;
    if (data.guests) params.guests = data.guests;
    if (data.value) { params.value = data.value; params.currency = 'PKR'; }
    if (data.target) params.target = data.target;
    window.gtag?.('event', name, params);
    if (window.fbq) {
      if (name === 'inquiry_submitted') window.fbq('track', 'Lead', params);
      else if (name === 'whatsapp_click' || name === 'phone_click') window.fbq('track', 'Contact', params);
      else window.fbq('trackCustom', name, params);
    }
  } catch { /* tracking must never break the page */ }
}
