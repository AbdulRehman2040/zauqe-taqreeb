// Small helpers shared by the admin screens.
export { formatPKR, formatDate, formatShortDate, isoDay } from '../../lib/shared/format';
export { displayPkPhone } from '../../lib/shared/phone';

export class ApiError extends Error {
  constructor(public status: number, message: string, public fieldErrors: Record<string, string> = {}) { super(message); }
}

/** What the signed-in account may do. Only hides buttons; the server checks every request. */
export function allowed(perm: import('../../lib/shared/roles').Permission): boolean {
  if (typeof document === 'undefined') return false;
  return (document.querySelector<HTMLMetaElement>('meta[name="zet-perms"]')?.content ?? '').split(' ').includes(perm);
}
const csrf = () => (typeof document === 'undefined' ? '' : document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '');

/** Calls an admin API endpoint and returns its JSON. Throws ApiError with the server's message on failure. */
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const method = opts.method ?? (opts.body === undefined ? 'GET' : 'POST');
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: { ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(method !== 'GET' ? { 'x-csrf-token': csrf() } : {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection and try again.');
  }
  if (res.status === 401 && typeof location !== 'undefined' && !path.includes('/auth/')) {
    location.href = `/admin/login?next=${encodeURIComponent(location.pathname + location.search)}`;
    throw new ApiError(401, 'Your session has ended. Please sign in again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status}).`, data.fieldErrors ?? {});
  return data as T;
}

export function toast(text: string, tone: 'ok' | 'error' = 'ok') {
  window.dispatchEvent(new CustomEvent('adm:toast', { detail: { text, tone } }));
}

export const errText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export const LEAD_STATUS_TONE: Record<string, string> = {
  New: 'bg-sky-100 text-sky-900',
  Contacted: 'bg-indigo-100 text-indigo-900',
  'Follow-up Required': 'bg-amber-100 text-amber-900',
  'Quotation Sent': 'bg-violet-100 text-violet-900',
  Negotiating: 'bg-orange-100 text-orange-900',
  Confirmed: 'bg-emerald-100 text-emerald-900',
  Lost: 'bg-stone-200 text-stone-700',
  Cancelled: 'bg-red-100 text-red-900',
  Tentative: 'bg-amber-100 text-amber-900',
  Completed: 'bg-stone-200 text-stone-800',
  Unpaid: 'bg-red-50 text-red-800',
  'Partially Paid': 'bg-amber-100 text-amber-900',
  Paid: 'bg-emerald-100 text-emerald-900',
  Refunded: 'bg-stone-200 text-stone-700',
  sent: 'bg-emerald-100 text-emerald-900',
  pending: 'bg-sky-100 text-sky-900',
  sending: 'bg-sky-100 text-sky-900',
  failed: 'bg-red-100 text-red-900',
};

/** Days between today (Karachi) and a date; negative means past. */
export function daysFromToday(d: string | Date) {
  const day = (x: Date) => Math.floor((x.getTime() + 5 * 3600_000) / 86400_000);
  return day(new Date(d)) - day(new Date());
}

/** YYYY-MM-DD in Karachi from an ISO string, for date inputs. */
export const inputDate = (d?: string | Date | null) =>
  d ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d)) : '';

/** YYYY-MM-DDTHH:mm in Karachi for datetime-local inputs. */
export function inputDateTime(d?: string | Date | null) {
  if (!d) return '';
  const k = new Date(new Date(d).getTime() + 5 * 3600_000);
  return k.toISOString().slice(0, 16);
}
/** Converts a datetime-local value (Karachi) to an ISO string with offset. */
export const fromInputDateTime = (v: string) => (v ? `${v}:00+05:00` : null);

export const waLink = (phone: string, text?: string) => `https://wa.me/${phone.replace(/\D/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
