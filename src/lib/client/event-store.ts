// Remembers the event details a visitor has typed so every form and calculator on the site starts pre-filled.
export interface EventDetails {
  eventType?: string;
  guests?: number;
  eventDate?: string;
  area?: string;
  packageSlug?: string;
  budgetPerPerson?: number;
  customDishes?: string[];
}
const KEY = 'zet:event';
const EVT = 'zet:event-change';

export function loadEvent(): EventDetails {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') ?? {}; } catch { return {}; }
}
export function saveEvent(patch: Partial<EventDetails>) {
  const next = { ...loadEvent(), ...patch };
  for (const k of Object.keys(next) as (keyof EventDetails)[]) if (next[k] === undefined || next[k] === '') delete next[k];
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent(EVT, { detail: next }));
  return next;
}
export function onEventChange(fn: (d: EventDetails) => void) {
  const h = (e: Event) => fn((e as CustomEvent<EventDetails>).detail);
  window.addEventListener(EVT, h);
  return () => window.removeEventListener(EVT, h);
}
