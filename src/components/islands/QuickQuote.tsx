import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Lock, PhoneCall } from 'lucide-react';
import GuestPicker from './GuestPicker';
import { loadEvent, saveEvent } from '../../lib/client/event-store';
import { track } from '../../lib/client/track';
import { attributionFields, idemKey, postStep, saveLastInquiry, submitInquiry, type FieldErrors } from '../../lib/client/inquiry';
import { formatPKR } from '../../lib/shared/format';
import { normalizePkPhone } from '../../lib/shared/phone';

interface Pkg { slug: string; name: string; pricePerHead: number; minGuests: number; highlights: string[] }
interface Props { eventTypes: readonly string[]; packages: Pkg[] }

type Step = 1 | 2 | 3;
interface Saved {
  step: Step; token?: string; reference?: string;
  name: string; phone: string; email: string;
  eventType: string; guests?: number; eventDate: string; area: string;
  choice: string; // a package slug, 'custom' or 'advise'
}

const STORE = 'zet:quick-quote';
const empty: Saved = { step: 1, name: '', phone: '', email: '', eventType: '', eventDate: '', area: '', choice: '' };
const steps = ['Your details', 'Your event', 'Your menu'];

function load(): Saved {
  try { return { ...empty, ...JSON.parse(sessionStorage.getItem(STORE) || '{}') }; } catch { return empty; }
}

/**
 * The home page quote quiz. Step 1 saves the name and number as a lead straight away, so the team can call
 * people who stop part-way. Steps 2 and 3 add to that same lead; the last step sends it like any quote request.
 */
export default function QuickQuote({ eventTypes, packages }: Props) {
  const [s, setS] = useState<Saved>(empty);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [startedAt] = useState(() => Date.now());
  const top = useRef<HTMLDivElement>(null);
  const firstField = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const saved = load();
    const ev = loadEvent();
    setS({ ...saved, eventType: saved.eventType || ev.eventType || '', guests: saved.guests ?? ev.guests, eventDate: saved.eventDate || ev.eventDate || '', area: saved.area || ev.area || '' });
  }, []);
  useEffect(() => { try { sessionStorage.setItem(STORE, JSON.stringify(s)); } catch { /* private mode */ } }, [s]);

  const set = <K extends keyof Saved>(k: K, v: Saved[K]) => { setS((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: '' })); };
  const go = (step: Step) => {
    setS((x) => ({ ...x, step })); setErrors({}); setFormError('');
    requestAnimationFrame(() => {
      const r = top.current?.getBoundingClientRect();
      if (r && r.top < 0) top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      firstField.current?.focus({ preventScroll: true });
    });
  };
  const restart = (msg: string) => { setS((x) => ({ ...x, step: 1, token: undefined, reference: undefined })); setFormError(msg); };

  async function next1(e: React.FormEvent) {
    e.preventDefault();
    const fe: FieldErrors = {};
    if (s.name.trim().length < 2) fe.name = 'Please enter your name.';
    if (!normalizePkPhone(s.phone)) fe.phone = 'Please enter a mobile number like 0323-8234457.';
    if (s.email && !/^\S+@\S+\.\S+$/.test(s.email)) fe.email = 'Please check your email address.';
    if (Object.keys(fe).length) { setErrors(fe); return; }
    setBusy(true); setFormError('');
    const r = await postStep('/api/inquiries/start', { name: s.name, phone: s.phone, email: s.email, ...attributionFields(), idempotencyKey: idemKey(), startedAt, website: (document.getElementById('qq-website') as HTMLInputElement | null)?.value ?? '' });
    setBusy(false);
    if (!r.ok) { setErrors(r.fieldErrors); setFormError(r.error); return; }
    track('quick_quote_started', { leadReference: r.reference, target: 'home-quiz' });
    setS((x) => ({ ...x, token: r.token, reference: r.reference }));
    go(2);
  }

  async function next2(e: React.FormEvent) {
    e.preventDefault();
    const fe: FieldErrors = {};
    if (!s.eventType) fe.eventType = 'Please choose the type of event.';
    if (!s.guests) fe.guests = 'Please choose or enter the number of guests.';
    if (Object.keys(fe).length) { setErrors(fe); return; }
    if (!s.token) { restart('Please enter your details first.'); return; }
    setBusy(true); setFormError('');
    const r = await postStep('/api/inquiries/progress', { leadToken: s.token, eventType: s.eventType, guests: s.guests, eventDate: s.eventDate, area: s.area });
    setBusy(false);
    if (!r.ok) { if (r.status === 410) { restart(r.error); return; } setErrors(r.fieldErrors); setFormError(r.error); return; }
    saveEvent({ eventType: s.eventType, guests: s.guests, eventDate: s.eventDate || undefined, area: s.area || undefined });
    track('calculator_used', { guests: s.guests, target: 'home-quiz' });
    go(3);
  }

  async function finish(e: React.FormEvent) {
    e.preventDefault();
    if (!s.choice) { setErrors({ choice: 'Please choose a menu, or let us suggest one.' }); return; }
    if (!s.token) { restart('Please enter your details first.'); return; }
    setBusy(true); setFormError('');
    const pkg = packages.find((p) => p.slug === s.choice);
    const message = s.choice === 'custom' ? 'Wants a custom menu, please call to plan it.' : s.choice === 'advise' ? 'Not sure which menu, please suggest one.' : undefined;
    const r = await submitInquiry({
      formType: 'quick', leadToken: s.token, name: s.name, phone: s.phone, email: s.email, eventType: s.eventType, guests: s.guests,
      eventDate: s.eventDate, area: s.area, packageSlug: pkg?.slug, message, preferredContact: 'Phone call', website: '',
    }, startedAt);
    if (!r.ok) {
      setBusy(false);
      if (/session ended/i.test(r.error)) { restart(r.error); return; }
      setErrors(r.fieldErrors); setFormError(r.error); return;
    }
    saveLastInquiry({
      reference: r.reference, formType: 'quick', name: s.name, eventType: s.eventType, guests: s.guests ?? 0, eventDate: s.eventDate || undefined,
      area: s.area || undefined, packageName: r.packageName, pricePerHead: r.pricePerHead, estimatedAmount: r.estimatedAmount, message, email: s.email || undefined, emailSent: r.emailSent,
    });
    try { sessionStorage.removeItem(STORE); } catch { /* ignore */ }
    window.location.href = `/thank-you?ref=${encodeURIComponent(r.reference)}`;
  }

  const err = (k: string) => errors[k] ? <p id={`qq-${k}-err`} className="mt-1.5 text-sm font-medium text-gold-soft" role="alert">{errors[k]}</p> : null;
  const aria = (k: string) => ({ 'aria-invalid': !!errors[k] || undefined, 'aria-describedby': errors[k] ? `qq-${k}-err` : undefined });
  const today = new Date().toISOString().slice(0, 10);
  const chip = (on: boolean) => `min-h-11 rounded-full border px-4 text-sm font-semibold transition ${on ? 'border-gold bg-gold text-ink' : 'border-white/20 text-ivory hover:border-gold'}`;
  const nextBtn = (label: string) => (
    <button type="submit" disabled={busy} className="btn-gold group w-full !min-h-14 text-base shadow-[0_18px_40px_-18px_rgba(212,175,103,.9)] disabled:opacity-70">
      {busy ? 'Saving…' : label}<ArrowRight size={18} aria-hidden="true" className="transition group-hover:translate-x-0.5" />
    </button>
  );

  return (
    <div ref={top} className="scroll-mt-28">
      {/* progress */}
      <ol className="mb-7 grid grid-cols-3 gap-2" aria-label="Quote steps">
        {steps.map((label, i) => {
          const n = (i + 1) as Step; const done = s.step > n; const on = s.step === n;
          return (
            <li key={label} aria-current={on ? 'step' : undefined}>
              <span className={`block h-1.5 rounded-full transition-colors ${done || on ? 'bg-gold' : 'bg-white/15'}`} />
              <span className={`mt-2 flex items-center gap-1 whitespace-nowrap text-[0.74rem] font-semibold sm:gap-1.5 sm:text-sm ${on ? 'text-gold-soft' : done ? 'text-ivory/80' : 'text-ivory/45'}`}>
                {done ? <Check size={14} aria-hidden="true" /> : <span className="tnum">{n}.</span>}<span className="sm:hidden">{['Details', 'Event', 'Menu'][i]}</span><span className="hidden sm:inline">{label}</span>
              </span>
            </li>
          );
        })}
      </ol>

      {formError && <p className="mb-4 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-ivory" role="alert">{formError}</p>}

      {s.step === 1 && (
        <form onSubmit={next1} noValidate className="space-y-4" aria-label="Step 1 of 3, your details">
          <p className="font-display text-2xl text-ivory">Who should we call?</p>
          <div>
            <label htmlFor="qq-name" className="field-label !text-ivory/70">Your name</label>
            <input id="qq-name" ref={(el) => { firstField.current = el; }} className="field field-dark !text-base" autoComplete="name" value={s.name} onChange={(e) => set('name', e.target.value)} maxLength={120} placeholder="e.g. Ayesha Khan" {...aria('name')} />
            {err('name')}
          </div>
          <div>
            <label htmlFor="qq-phone" className="field-label !text-ivory/70">Mobile or WhatsApp number</label>
            <input id="qq-phone" type="tel" inputMode="tel" className="field field-dark tnum !text-base" autoComplete="tel" value={s.phone} onChange={(e) => set('phone', e.target.value)} maxLength={30} placeholder="03XX-XXXXXXX" {...aria('phone')} />
            {err('phone')}
          </div>
          <div>
            <label htmlFor="qq-email" className="field-label !text-ivory/70">Email <span className="font-normal normal-case tracking-normal text-ivory/45">(optional)</span></label>
            <input id="qq-email" type="email" inputMode="email" className="field field-dark !text-base" autoComplete="email" value={s.email} onChange={(e) => set('email', e.target.value)} maxLength={200} placeholder="you@example.com" {...aria('email')} />
            {err('email')}
          </div>
          <div className="hidden" aria-hidden="true"><label htmlFor="qq-website">Website</label><input id="qq-website" name="website" tabIndex={-1} autoComplete="off" /></div>
          {nextBtn('Next: your event')}
          <p className="flex items-center justify-center gap-1.5 text-xs text-ivory/55"><Lock size={12} aria-hidden="true" />Only our team sees your number. No spam, no payment needed.</p>
        </form>
      )}

      {s.step === 2 && (
        <form onSubmit={next2} noValidate className="space-y-5" aria-label="Step 2 of 3, your event">
          <p className="font-display text-2xl text-ivory">Tell us about the event{s.name ? `, ${s.name.trim().split(/\s+/)[0]}` : ''}</p>
          <fieldset>
            <legend className="field-label !text-ivory/70">Type of event</legend>
            <div className="flex flex-wrap gap-1.5" role="group" {...aria('eventType')}>
              {eventTypes.map((t, i) => (
                <button key={t} type="button" ref={i === 0 ? (el) => { firstField.current = el; } : undefined} aria-pressed={s.eventType === t} className={chip(s.eventType === t)} onClick={() => set('eventType', t)}>{t}</button>
              ))}
            </div>
            {err('eventType')}
          </fieldset>
          <div>
            <GuestPicker value={s.guests} onChange={(n) => set('guests', n)} tone="dark" />
            {err('guests')}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="qq-date" className="field-label !text-ivory/70">Event date <span className="font-normal normal-case tracking-normal text-ivory/45">(if known)</span></label>
              <input id="qq-date" type="date" min={today} className="field field-dark !text-base" value={s.eventDate} onChange={(e) => set('eventDate', e.target.value)} {...aria('eventDate')} />
              {err('eventDate')}
            </div>
            <div>
              <label htmlFor="qq-area" className="field-label !text-ivory/70">Area in Karachi</label>
              <input id="qq-area" className="field field-dark !text-base" placeholder="e.g. DHA, Gulshan" value={s.area} onChange={(e) => set('area', e.target.value)} maxLength={120} />
            </div>
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={() => go(1)} className="inline-flex min-h-14 items-center gap-1.5 rounded-full border border-white/20 px-5 text-sm font-semibold text-ivory hover:border-gold" aria-label="Back to your details"><ArrowLeft size={16} aria-hidden="true" />Back</button>
            <div className="flex-1">{nextBtn('Next: choose a menu')}</div>
          </div>
        </form>
      )}

      {s.step === 3 && (
        <form onSubmit={finish} noValidate className="space-y-4" aria-label="Step 3 of 3, your menu">
          <p className="font-display text-2xl text-ivory">Pick a menu for {s.guests} guests</p>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Menu" {...aria('choice')}>
            {packages.map((p, i) => {
              const on = s.choice === p.slug;
              const total = s.guests ? Math.max(s.guests, p.minGuests) * p.pricePerHead : 0;
              return (
                <label key={p.slug} className={`relative flex cursor-pointer flex-col rounded-2xl border p-3.5 transition ${on ? 'border-gold bg-gold/10' : 'border-white/15 hover:border-gold/60'}`}>
                  <input type="radio" name="qq-menu" value={p.slug} checked={on} onChange={() => set('choice', p.slug)} className="sr-only" ref={i === 0 ? (el) => { firstField.current = el; } : undefined} />
                  <span className="flex items-baseline justify-between gap-2"><span className="font-bold text-ivory">{p.name}</span><span className="tnum text-sm font-bold text-gold-soft">{formatPKR(p.pricePerHead)}<span className="font-normal text-ivory/55">/guest</span></span></span>
                  <span className="mt-0.5 line-clamp-1 text-xs text-ivory/60">{p.highlights.slice(0, 3).join(', ')}</span>
                  {total > 0 && <span className="tnum mt-1 text-xs text-ivory/75">About {formatPKR(total)} in total</span>}
                  {on && <Check size={16} className="absolute right-3 top-3 hidden text-gold" aria-hidden="true" />}
                </label>
              );
            })}
            {[['custom', 'Build my own menu', 'Choose dishes with our team on the call'], ['advise', 'Not sure yet', 'We will suggest a menu for your budget']].map(([v, t, d]) => (
              <label key={v} className={`flex cursor-pointer flex-col rounded-2xl border border-dashed p-3.5 transition ${s.choice === v ? 'border-gold bg-gold/10' : 'border-white/25 hover:border-gold/60'}`}>
                <input type="radio" name="qq-menu" value={v} checked={s.choice === v} onChange={() => set('choice', v)} className="sr-only" />
                <span className="font-bold text-ivory">{t}</span>
                <span className="mt-0.5 text-xs text-ivory/60">{d}</span>
              </label>
            ))}
          </div>
          {err('choice')}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={() => go(2)} className="inline-flex min-h-14 items-center gap-1.5 rounded-full border border-white/20 px-5 text-sm font-semibold text-ivory hover:border-gold" aria-label="Back to your event"><ArrowLeft size={16} aria-hidden="true" />Back</button>
            <div className="flex-1">{nextBtn('Get my quote')}</div>
          </div>
          <p className="flex items-center justify-center gap-1.5 text-xs text-ivory/60"><PhoneCall size={12} aria-hidden="true" />Our team calls you back within 2 to 3 hours.</p>
        </form>
      )}
    </div>
  );
}
