import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ArrowLeft, ArrowRight, X, Pencil } from 'lucide-react';
import GuestPicker from './GuestPicker';
import { normalizePkPhone } from '../../lib/shared/phone';
import { formatPKR, formatDate, shortName } from '../../lib/shared/format';
import { CONTACT_METHODS } from '../../lib/shared/constants';
import { buildWhatsAppMessage, whatsappUrl } from '../../lib/shared/whatsapp';
import { loadEvent, saveEvent } from '../../lib/client/event-store';
import { getAttribution, track } from '../../lib/client/track';
import type { Pkg, Contact } from './types';

interface Props { packages: Pkg[]; eventTypes: readonly string[]; contacts: Contact[]; businessName: string }

interface FormState {
  eventType: string; guests?: number; eventDate: string; eventTime: string; venue: string; area: string; city: string;
  packageSlug: string; budgetPerPerson: string; totalBudget: string; customDishes: string[]; message: string;
  name: string; phone: string; email: string; preferredContact: string; website: string;
}
const empty: FormState = { eventType: '', eventDate: '', eventTime: '', venue: '', area: '', city: 'Karachi', packageSlug: '', budgetPerPerson: '', totalBudget: '', customDishes: [], message: '', name: '', phone: '', email: '', preferredContact: 'WhatsApp', website: '' };
type Errors = Partial<Record<keyof FormState | 'form', string>>;
const STEP_FIELDS: (keyof FormState)[][] = [
  ['eventType', 'guests', 'eventDate', 'eventTime', 'venue', 'area', 'city'],
  ['packageSlug', 'budgetPerPerson', 'totalBudget', 'customDishes', 'message'],
  ['name', 'phone', 'email', 'preferredContact'],
];
const STEPS = ['Event details', 'Package & budget', 'Contact information'];
const KEY_STORE = 'zet:inquiry-key';

function idemKey() {
  try {
    const k = sessionStorage.getItem(KEY_STORE);
    if (k) return k;
    const n = (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9-]/g, '');
    sessionStorage.setItem(KEY_STORE, n);
    return n;
  } catch { return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`; }
}

interface Success { reference: string; estimatedAmount?: number; packageName?: string; pricePerHead?: number; emailSent?: boolean }

export default function InquiryForm({ packages, eventTypes, contacts, businessName }: Props) {
  const [f, setF] = useState<FormState>(empty);
  const [step, setStep] = useState(0);
  const [review, setReview] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<Success | null>(null);
  const startedAt = useRef(Date.now());
  const startedTracked = useRef(false);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const e = loadEvent();
    const params = new URLSearchParams(location.search);
    const pkg = params.get('package') ?? e.packageSlug ?? '';
    const wantsMenu = params.get('menu') === '1';
    setF((s) => ({
      ...s,
      eventType: e.eventType ?? '', guests: e.guests, eventDate: e.eventDate ?? '', area: e.area ?? '',
      packageSlug: wantsMenu ? 'custom' : packages.some((p) => p.slug === pkg) ? pkg : (e.customDishes?.length ? 'custom' : ''),
      customDishes: e.customDishes ?? [],
    }));
    startedAt.current = Date.now();
  }, [packages]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrors((er) => ({ ...er, [k]: undefined, form: undefined }));
    if (!startedTracked.current) { startedTracked.current = true; track('inquiry_started'); }
    if (k === 'eventType' || k === 'eventDate' || k === 'area') saveEvent({ [k]: (v as string) || undefined });
    if (k === 'guests') saveEvent({ guests: v as number | undefined });
    if (k === 'packageSlug') saveEvent({ packageSlug: v && v !== 'custom' ? (v as string) : undefined });
  };

  const pkg = packages.find((p) => p.slug === f.packageSlug);
  const estimateTotal = pkg && f.guests ? pkg.pricePerHead * f.guests : undefined;
  const today = new Date().toISOString().slice(0, 10);

  const validateStep = (i: number): Errors => {
    const er: Errors = {};
    if (i === 0) {
      if (!f.eventType) er.eventType = 'Please choose the type of event.';
      if (!f.guests || f.guests < 1) er.guests = 'Please choose or enter the number of guests.';
      else if (f.guests > 20000) er.guests = 'Please check the number of guests.';
      if (f.eventDate && f.eventDate < today) er.eventDate = 'Please choose a date that has not passed.';
    }
    if (i === 2) {
      if (f.name.trim().length < 2) er.name = 'Please enter your full name.';
      if (!normalizePkPhone(f.phone)) er.phone = 'Please enter a valid Pakistani number, e.g. 0323-8234457.';
      if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) er.email = 'Please enter a valid email address.';
    }
    return er;
  };

  const scrollTop = () => top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const next = () => {
    const er = validateStep(step);
    setErrors(er);
    if (Object.keys(er).length) { focusFirstError(er); return; }
    if (step < 2) { setStep(step + 1); scrollTop(); } else { setReview(true); scrollTop(); }
  };
  const focusFirstError = (er: Errors) => {
    const k = Object.keys(er)[0];
    requestAnimationFrame(() => document.getElementById(`iq-${k}`)?.focus());
  };

  const submit = async () => {
    if (sending) return;
    for (let i = 0; i < 3; i++) {
      const er = validateStep(i);
      if (Object.keys(er).length) { setErrors(er); setReview(false); setStep(i); focusFirstError(er); return; }
    }
    setSending(true); setErrors({});
    const a = getAttribution();
    const body = {
      name: f.name, phone: f.phone, eventType: f.eventType, guests: f.guests, email: f.email, eventDate: f.eventDate, eventTime: f.eventTime,
      venue: f.venue, area: f.area, city: f.city || 'Karachi',
      packageSlug: f.packageSlug && f.packageSlug !== 'custom' ? f.packageSlug : undefined,
      budgetPerPerson: f.budgetPerPerson || undefined, totalBudget: f.totalBudget || undefined,
      customDishes: f.customDishes, message: f.message, preferredContact: f.preferredContact || undefined,
      utmSource: a.utmSource, utmMedium: a.utmMedium, utmCampaign: a.utmCampaign, utmTerm: a.utmTerm, utmContent: a.utmContent,
      referrer: a.referrer, landingPage: a.landingPage, formPage: location.pathname,
      idempotencyKey: idemKey(), website: f.website, startedAt: startedAt.current,
    };
    try {
      const res = await fetch('/api/inquiries', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        const fe: Errors = data.fieldErrors ?? {};
        const firstStep = STEP_FIELDS.findIndex((fields) => fields.some((k) => fe[k]));
        setErrors({ ...fe, form: data.error ?? 'We could not send your inquiry. Please try again.' });
        if (firstStep >= 0) { setReview(false); setStep(firstStep); }
        return;
      }
      try { sessionStorage.removeItem(KEY_STORE); } catch { /* ignore */ }
      saveEvent({ customDishes: [] });
      setDone({ reference: data.reference, estimatedAmount: data.estimatedAmount, packageName: data.packageName, pricePerHead: data.pricePerHead, emailSent: data.emailSent });
      track('inquiry_submitted', { packageSlug: body.packageSlug, guests: f.guests, value: data.estimatedAmount, leadReference: data.reference });
      scrollTop();
    } catch {
      setErrors({ form: 'Your connection dropped before the inquiry was sent. Please try again; you will not get a duplicate.' });
    } finally {
      setSending(false);
    }
  };

  const waMessage = useMemo(() => buildWhatsAppMessage({
    reference: done?.reference, name: f.name || undefined, eventType: f.eventType, date: f.eventDate, guests: f.guests,
    location: [f.venue, f.area].filter(Boolean).join(', ') || undefined, packageName: pkg ? `${pkg.name} (${pkg.number})` : undefined,
    pricePerHead: pkg?.pricePerHead, estimatedTotal: estimateTotal, dishes: f.packageSlug === 'custom' || !pkg ? f.customDishes : undefined, notes: f.message || undefined,
  }, businessName), [done, f, pkg, estimateTotal, businessName]);

  const Err = ({ k }: { k: keyof FormState }) => errors[k] ? <p id={`iq-${k}-err`} className="field-error" role="alert">{errors[k]}</p> : null;
  const inv = (k: keyof FormState) => ({ 'aria-invalid': errors[k] ? true : undefined, 'aria-describedby': errors[k] ? `iq-${k}-err` : undefined });

  if (done) {
    return (
      <div ref={top} className="scroll-mt-28 rounded-[26px] border border-line bg-white p-6 shadow-[0_30px_60px_-40px_rgba(13,12,10,.5)] sm:p-10" role="status" aria-live="polite">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-onyx text-gold-soft"><Check size={24} aria-hidden="true" /></span>
        <h2 className="mt-5 font-display text-4xl text-ink">Thank you, we have your inquiry</h2>
        <p className="mt-3 text-lg text-stone">Your reference number is <strong className="tnum whitespace-nowrap text-ink">{done.reference}</strong>. Please keep it for your records.</p>
        <p className="mt-3 text-stone">Our team will contact you soon by {f.preferredContact === 'Phone call' ? 'phone' : f.preferredContact === 'Email' ? 'email' : 'WhatsApp'} to confirm availability, menu details and pricing. Your booking is pending confirmation until then.</p>
        {done.estimatedAmount ? <p className="mt-3 text-stone">Estimated total for {f.guests} guests on the {done.packageName} package: <strong className="tnum text-ink">{formatPKR(done.estimatedAmount)}</strong>. This is an estimate; your quotation confirms the final price.</p> : null}
        {f.email && <p className="mt-3 text-sm text-stone">{done.emailSent ? `A confirmation email is on its way to ${f.email}.` : `We will also send a confirmation to ${f.email}.`}</p>}
        <div className="mt-7 border-t border-line pt-6">
          <p className="font-medium text-ink">Want a faster reply? Continue on WhatsApp with your reference attached.</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            {contacts.map((c) => (
              <a key={c.whatsapp} href={whatsappUrl(c.whatsapp, waMessage)} target="_blank" rel="noopener" className="btn-wa"
                onClick={() => track('whatsapp_click', { target: 'inquiry-success', leadReference: done.reference })}>
                WhatsApp {shortName(c.name)}
              </a>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const fieldsFor = (i: number) => {
    if (i === 0) return (
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="iq-eventType" className="field-label">Event type <span className="text-gold-deep">*</span></label>
          <select id="iq-eventType" className="field" value={f.eventType} onChange={(e) => set('eventType', e.target.value)} {...inv('eventType')}>
            <option value="">Select the type of event</option>
            {eventTypes.map((t) => <option key={t}>{t}</option>)}
          </select>
          <Err k="eventType" />
        </div>
        <div className="sm:col-span-2" id="iq-guests" tabIndex={-1}>
          <GuestPicker value={f.guests} onChange={(n) => set('guests', n)} label="Number of guests *" />
          <Err k="guests" />
        </div>
        <div>
          <label htmlFor="iq-eventDate" className="field-label">Event date</label>
          <input id="iq-eventDate" type="date" min={today} className="field" value={f.eventDate} onChange={(e) => set('eventDate', e.target.value)} {...inv('eventDate')} />
          <Err k="eventDate" />
        </div>
        <div>
          <label htmlFor="iq-eventTime" className="field-label">Event time</label>
          <input id="iq-eventTime" type="time" className="field" value={f.eventTime} onChange={(e) => set('eventTime', e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="iq-venue" className="field-label">Venue name</label>
          <input id="iq-venue" type="text" maxLength={160} className="field" placeholder="Marquee, banquet hall, home or office" value={f.venue} onChange={(e) => set('venue', e.target.value)} />
        </div>
        <div>
          <label htmlFor="iq-area" className="field-label">Area</label>
          <input id="iq-area" type="text" maxLength={120} className="field" placeholder="e.g. DHA Phase 6" value={f.area} onChange={(e) => set('area', e.target.value)} />
        </div>
        <div>
          <label htmlFor="iq-city" className="field-label">City</label>
          <input id="iq-city" type="text" maxLength={60} className="field" value={f.city} onChange={(e) => set('city', e.target.value)} />
        </div>
      </div>
    );
    if (i === 1) return (
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="iq-packageSlug" className="field-label">Package</label>
          <select id="iq-packageSlug" className="field" value={f.packageSlug} onChange={(e) => set('packageSlug', e.target.value)}>
            <option value="">Not sure yet: please suggest one</option>
            {packages.map((p) => <option key={p.slug} value={p.slug}>{p.name} ({p.number}) · {formatPKR(p.pricePerHead)} per person</option>)}
            <option value="custom">Custom menu</option>
          </select>
          {pkg && (
            <div className="mt-3 bg-sand/70 p-4 text-sm text-umber">
              <p><strong className="text-ink">{pkg.name}:</strong> {pkg.items.join(', ')}</p>
              {f.guests ? <p className="mt-2 tnum">Estimate: {f.guests} guests × {formatPKR(pkg.pricePerHead)} = <strong className="text-ink">{formatPKR(estimateTotal)}</strong></p> : null}
              {f.guests && f.guests < pkg.minGuests ? <p className="mt-1 text-gold-deep">This package is for {pkg.minGuests}+ guests. We will suggest options for your guest count.</p> : null}
            </div>
          )}
        </div>
        {(f.packageSlug === 'custom' || f.customDishes.length > 0) && (
          <div className="sm:col-span-2">
            <p className="field-label">Selected dishes</p>
            {f.customDishes.length ? (
              <ul className="flex flex-wrap gap-2">
                {f.customDishes.map((d) => (
                  <li key={d} className="chip !pr-1.5">{d}
                    <button type="button" aria-label={`Remove ${d}`} className="inline-flex h-6 w-6 items-center justify-center text-stone hover:text-ink" onClick={() => set('customDishes', f.customDishes.filter((x) => x !== d))}><X size={13} /></button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-stone">No dishes selected yet.</p>}
            <a href="/custom-menu" className="link-gold mt-3 inline-block text-sm font-semibold">{f.customDishes.length ? 'Change dishes in the menu builder' : 'Choose dishes in the menu builder'}</a>
          </div>
        )}
        <div>
          <label htmlFor="iq-budgetPerPerson" className="field-label">Budget per person (Rs.)</label>
          <input id="iq-budgetPerPerson" type="number" inputMode="numeric" min={0} className="field tnum" placeholder="Optional" value={f.budgetPerPerson} onChange={(e) => set('budgetPerPerson', e.target.value)} />
        </div>
        <div>
          <label htmlFor="iq-totalBudget" className="field-label">Total budget (Rs.)</label>
          <input id="iq-totalBudget" type="number" inputMode="numeric" min={0} className="field tnum" placeholder="Optional" value={f.totalBudget} onChange={(e) => set('totalBudget', e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="iq-message" className="field-label">Additional requirements</label>
          <textarea id="iq-message" rows={4} maxLength={2000} className="field" placeholder="Serving style, dietary needs, extra dishes, timings…" value={f.message} onChange={(e) => set('message', e.target.value)} />
        </div>
      </div>
    );
    return (
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="iq-name" className="field-label">Full name <span className="text-gold-deep">*</span></label>
          <input id="iq-name" type="text" autoComplete="name" maxLength={120} className="field" value={f.name} onChange={(e) => set('name', e.target.value)} {...inv('name')} />
          <Err k="name" />
        </div>
        <div>
          <label htmlFor="iq-phone" className="field-label">WhatsApp number <span className="text-gold-deep">*</span></label>
          <input id="iq-phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={30} className="field tnum" placeholder="0323-8234457" value={f.phone} onChange={(e) => set('phone', e.target.value)} {...inv('phone')} />
          <Err k="phone" />
        </div>
        <div>
          <label htmlFor="iq-email" className="field-label">Email</label>
          <input id="iq-email" type="email" autoComplete="email" maxLength={200} className="field" placeholder="Optional, for a confirmation" value={f.email} onChange={(e) => set('email', e.target.value)} {...inv('email')} />
          <Err k="email" />
        </div>
        <fieldset className="sm:col-span-2">
          <legend className="field-label">Preferred contact method</legend>
          <div className="flex flex-wrap gap-2">
            {CONTACT_METHODS.map((m) => (
              <label key={m} className={`chip cursor-pointer ${f.preferredContact === m ? 'chip-active' : ''}`}>
                <input type="radio" name="iq-contact" value={m} checked={f.preferredContact === m} onChange={() => set('preferredContact', m)} className="sr-only" />{m}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="hidden" aria-hidden="true">
          <label htmlFor="iq-website">Leave this field empty</label>
          <input id="iq-website" type="text" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set('website', e.target.value)} />
        </div>
      </div>
    );
  };

  const summaryRows: [string, string | undefined, number][] = [
    ['Event', f.eventType, 0], ['Guests', f.guests ? String(f.guests) : undefined, 0],
    ['Date', f.eventDate ? formatDate(`${f.eventDate}T12:00:00+05:00`) + (f.eventTime ? `, ${f.eventTime}` : '') : 'To be decided', 0],
    ['Venue', [f.venue, f.area, f.city].filter(Boolean).join(', ') || undefined, 0],
    ['Package', pkg ? `${pkg.name} · ${formatPKR(pkg.pricePerHead)} per person` : f.packageSlug === 'custom' ? 'Custom menu' : 'Please suggest one', 1],
    ['Dishes', f.customDishes.length && (f.packageSlug === 'custom' || !pkg) ? f.customDishes.join(', ') : undefined, 1],
    ['Estimate', estimateTotal ? formatPKR(estimateTotal) : undefined, 1],
    ['Budget', [f.budgetPerPerson && `${formatPKR(Number(f.budgetPerPerson))} per person`, f.totalBudget && `${formatPKR(Number(f.totalBudget))} total`].filter(Boolean).join(' · ') || undefined, 1],
    ['Requirements', f.message || undefined, 1],
    ['Name', f.name, 2], ['WhatsApp', f.phone, 2], ['Email', f.email || undefined, 2], ['Contact by', f.preferredContact, 2],
  ];

  return (
    <div ref={top} className="scroll-mt-28 overflow-hidden rounded-[26px] border border-line bg-white shadow-[0_30px_60px_-40px_rgba(13,12,10,.5)]">
      <ol className="grid grid-cols-3 border-b border-line" aria-label="Form steps">
        {STEPS.map((s, i) => {
          const state = review || i < step ? 'done' : i === step ? 'current' : 'todo';
          return (
            <li key={s} aria-current={state === 'current' ? 'step' : undefined} className={`relative px-3 py-4 sm:px-5 ${state === 'current' ? 'bg-ivory' : ''}`}>
              <span className={`absolute inset-x-0 top-0 h-[3px] ${state === 'todo' ? 'bg-transparent' : 'bg-gold'}`} aria-hidden="true" />
              <span className="tnum block text-[11px] font-semibold uppercase tracking-[0.2em] text-stone">Step {i + 1}</span>
              <span className={`mt-1 block text-[0.86rem] font-semibold leading-tight sm:text-[0.95rem] ${state === 'todo' ? 'text-stone' : 'text-ink'}`}>{s}</span>
            </li>
          );
        })}
      </ol>
      <form className="p-5 sm:p-8" noValidate onSubmit={(e) => { e.preventDefault(); if (review) submit(); else next(); }}>
        {errors.form && (
          <div className="mb-6 rounded-xl border-l-[3px] border-red-800 bg-red-50 p-4 text-sm text-red-900" role="alert">
            <p>{errors.form}</p>
            <p className="mt-1">You can also reach us directly on <a className="font-semibold underline" href={whatsappUrl(contacts[0].whatsapp, waMessage)} target="_blank" rel="noopener">WhatsApp</a>.</p>
          </div>
        )}
        {!review ? (
          <>
            <h3 className="mb-6 font-display text-[1.9rem] text-ink">{STEPS[step]}</h3>
            {fieldsFor(step)}
            <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-6">
              {step > 0 ? <button type="button" className="btn border border-line text-umber hover:border-ink" onClick={() => { setStep(step - 1); scrollTop(); }}><ArrowLeft size={17} aria-hidden="true" />Back</button> : <span />}
              <button type="submit" className="btn-ink">{step < 2 ? 'Continue' : 'Review inquiry'}<ArrowRight size={17} aria-hidden="true" /></button>
            </div>
          </>
        ) : (
          <>
            <h3 className="font-display text-[1.9rem] text-ink">Check your details</h3>
            <p className="mt-1 text-sm text-stone">Nothing is sent until you press Send inquiry.</p>
            <dl className="mt-6 divide-y divide-line border-y border-line">
              {summaryRows.filter(([, v]) => v).map(([k, v, s]) => (
                <div key={k} className="grid grid-cols-[110px_1fr_auto] items-start gap-3 py-3 text-[0.95rem] sm:grid-cols-[150px_1fr_auto]">
                  <dt className="text-stone">{k}</dt><dd className="text-ink">{v}</dd>
                  <button type="button" className="inline-flex h-8 w-8 items-center justify-center text-stone hover:text-ink" aria-label={`Edit ${k}`} onClick={() => { setReview(false); setStep(s); }}><Pencil size={14} /></button>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-xs leading-relaxed text-stone">By sending, you agree that we may contact you about this event. See our <a href="/privacy" className="underline">privacy policy</a>. Prices shown are estimates until confirmed in a quotation.</p>
            <div className="mt-6 flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
              <button type="button" className="btn border border-line text-umber hover:border-ink" onClick={() => setReview(false)}><ArrowLeft size={17} aria-hidden="true" />Edit</button>
              <button type="submit" className="btn-gold sm:min-w-56" disabled={sending} aria-busy={sending}>{sending ? 'Sending…' : 'Send inquiry'}</button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
