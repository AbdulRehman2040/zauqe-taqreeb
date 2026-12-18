import { useEffect, useRef, useState } from 'react';
import { Check, ArrowLeft, ArrowRight, X, Sparkles, UtensilsCrossed, Lock } from 'lucide-react';
import GuestPicker from './GuestPicker';
import { normalizePkPhone } from '../../lib/shared/phone';
import { formatPKR } from '../../lib/shared/format';
import { optimizedUrl, stockSrcset } from '../../lib/shared/images';
import { whatsappUrl, buildWhatsAppMessage } from '../../lib/shared/whatsapp';
import { loadEvent, saveEvent } from '../../lib/client/event-store';
import { track } from '../../lib/client/track';
import { submitInquiry, saveLastInquiry, type FieldErrors } from '../../lib/client/inquiry';
import type { Pkg, Contact } from './types';

interface Props { packages: Pkg[]; eventTypes: readonly string[]; contacts: Contact[]; businessName: string }

/** '' = not sure yet, 'custom' = own menu from the menu builder, otherwise a package slug. */
type Choice = '' | 'custom' | string;

interface Details { name: string; phone: string; email: string; eventType: string; guests?: number; eventDate: string; area: string; message: string; website: string }
const emptyDetails: Details = { name: '', phone: '', email: '', eventType: '', eventDate: '', area: '', message: '', website: '' };

const STEPS = ['Choose your menu', 'Your details'];

export default function QuoteForm({ packages, eventTypes, contacts, businessName }: Props) {
  const [step, setStep] = useState(0);
  const [choice, setChoice] = useState<Choice>('');
  const [dishes, setDishes] = useState<string[]>([]);
  const [d, setD] = useState<Details>(emptyDetails);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const [more, setMore] = useState(false);
  const startedAt = useRef(Date.now());
  const startedTracked = useRef(false);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const e = loadEvent();
    const params = new URLSearchParams(location.search);
    const want = params.get('package') ?? '';
    const wantsMenu = params.get('menu') === '1';
    const saved = e.customDishes ?? [];
    let c: Choice = '';
    if (wantsMenu && saved.length) c = 'custom';
    else if (packages.some((p) => p.slug === want)) c = want;
    setChoice(c);
    setDishes(saved);
    setD((s) => ({ ...s, eventType: e.eventType ?? '', guests: e.guests, eventDate: e.eventDate ?? '', area: e.area ?? '' }));
    // Arriving with a package or menu already picked skips straight to the details.
    if (want && c === want) setStep(1);
    if (wantsMenu && saved.length) setStep(1);
    startedAt.current = Date.now();
  }, [packages]);

  const started = () => { if (!startedTracked.current) { startedTracked.current = true; track('inquiry_started', { target: 'quote' }); } };
  const set = <K extends keyof Details>(k: K, v: Details[K]) => {
    setD((s) => ({ ...s, [k]: v }));
    setErrors((er) => { const n = { ...er }; delete n[k]; return n; });
    setFormError('');
    started();
    if (k === 'eventType' || k === 'eventDate' || k === 'area') saveEvent({ [k]: (v as string) || undefined });
    if (k === 'guests') saveEvent({ guests: v as number | undefined });
  };
  const pick = (c: Choice) => {
    setChoice(c); started();
    saveEvent({ packageSlug: c && c !== 'custom' ? c : undefined });
  };

  const pkg = packages.find((p) => p.slug === choice);
  const estimate = pkg && d.guests ? pkg.pricePerHead * d.guests : undefined;
  const today = new Date().toISOString().slice(0, 10);
  const scrollTop = () => top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const validate = (): FieldErrors => {
    const er: FieldErrors = {};
    if (d.name.trim().length < 2) er.name = 'Please enter your full name.';
    if (!normalizePkPhone(d.phone)) er.phone = 'Please enter a valid Pakistani number, e.g. 0323-8234457.';
    if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email.trim())) er.email = 'Please enter a valid email address.';
    if (!d.eventType) er.eventType = 'Please choose the type of event.';
    if (!d.guests || d.guests < 1) er.guests = 'Please choose or enter the number of guests.';
    else if (d.guests > 20000) er.guests = 'Please check the number of guests.';
    if (d.eventDate && d.eventDate < today) er.eventDate = 'Please choose a date that has not passed.';
    return er;
  };
  const focusFirst = (er: FieldErrors) => { const k = Object.keys(er)[0]; if (k) requestAnimationFrame(() => document.getElementById(`qf-${k}`)?.focus()); };

  const submit = async () => {
    if (sending) return;
    const er = validate();
    setErrors(er);
    if (Object.keys(er).length) { focusFirst(er); return; }
    setSending(true); setFormError('');
    const body = {
      formType: 'quote', name: d.name, phone: d.phone, email: d.email, eventType: d.eventType, guests: d.guests,
      eventDate: d.eventDate, area: d.area, city: 'Karachi', message: d.message, preferredContact: 'WhatsApp',
      packageSlug: pkg?.slug, customDishes: choice === 'custom' ? dishes : [], website: d.website,
    };
    const r = await submitInquiry(body, startedAt.current);
    if (!r.ok) {
      setSending(false);
      setErrors(r.fieldErrors);
      setFormError(r.error);
      if (r.fieldErrors.packageSlug) { setStep(0); scrollTop(); } else focusFirst(r.fieldErrors);
      return;
    }
    saveEvent({ customDishes: [] });
    saveLastInquiry({
      reference: r.reference, formType: 'quote', name: d.name.trim(), eventType: d.eventType, guests: d.guests!,
      eventDate: d.eventDate || undefined, area: d.area || undefined, packageName: r.packageName, pricePerHead: r.pricePerHead,
      estimatedAmount: r.estimatedAmount, dishes: choice === 'custom' ? dishes : undefined, message: d.message || undefined,
      email: d.email || undefined, emailSent: r.emailSent,
    });
    location.href = `/thank-you?ref=${encodeURIComponent(r.reference)}`;
  };

  const waHelp = whatsappUrl(contacts[0]?.whatsapp ?? '', buildWhatsAppMessage({
    name: d.name || undefined, eventType: d.eventType || undefined, guests: d.guests, date: d.eventDate || undefined,
    packageName: pkg ? `${pkg.name} (${pkg.number})` : undefined, dishes: choice === 'custom' ? dishes : undefined,
  }, businessName));

  const Err = ({ k }: { k: string }) => errors[k] ? <p id={`qf-${k}-err`} className="field-error" role="alert">{errors[k]}</p> : null;
  const inv = (k: string) => ({ 'aria-invalid': errors[k] ? true : undefined, 'aria-describedby': errors[k] ? `qf-${k}-err` : undefined });

  const choiceLabel = pkg ? `${pkg.name} · ${formatPKR(pkg.pricePerHead)} per person` : choice === 'custom' ? `Your own menu${dishes.length ? ` (${dishes.length} dishes)` : ''}` : 'Not sure yet: please suggest one';

  const option = (key: Choice, body: React.ReactNode, extra = '') => {
    const active = choice === key;
    return (
      <label className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-white transition ${active ? 'border-ink ring-2 ring-gold/60' : 'border-line hover:border-gold'} ${extra}`}>
        <input type="radio" name="qf-menu" value={key} checked={active} onChange={() => pick(key)} className="sr-only" />
        {body}
        <span className={`absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-full border ${active ? 'border-gold bg-gold text-ink' : 'border-white/70 bg-black/25 text-transparent'}`} aria-hidden="true"><Check size={15} /></span>
      </label>
    );
  };

  return (
    <div ref={top} className="scroll-mt-28 overflow-hidden rounded-[26px] border border-line bg-white shadow-[0_30px_60px_-40px_rgba(13,12,10,.5)]">
      <ol className="grid grid-cols-2 border-b border-line" aria-label="Form steps">
        {STEPS.map((s, i) => {
          const state = i < step ? 'done' : i === step ? 'current' : 'todo';
          return (
            <li key={s} aria-current={state === 'current' ? 'step' : undefined} className={`relative px-4 py-4 sm:px-6 ${state === 'current' ? 'bg-ivory' : ''}`}>
              <span className={`absolute inset-x-0 top-0 h-[3px] ${state === 'todo' ? 'bg-transparent' : 'bg-gold'}`} aria-hidden="true" />
              <span className="tnum block text-[11px] font-semibold uppercase tracking-[0.2em] text-stone">Step {i + 1} of 2</span>
              <span className={`mt-1 block text-[0.95rem] font-semibold leading-tight ${state === 'todo' ? 'text-stone' : 'text-ink'}`}>{s}</span>
            </li>
          );
        })}
      </ol>

      <form className="p-5 sm:p-8" noValidate onSubmit={(e) => { e.preventDefault(); if (step === 0) { setStep(1); scrollTop(); } else void submit(); }}>
        {formError && (
          <div className="mb-6 rounded-xl border-l-[3px] border-red-800 bg-red-50 p-4 text-sm text-red-900" role="alert">
            <p>{formError}</p>
            <p className="mt-1">You can also reach us directly on <a className="font-semibold underline" href={waHelp} target="_blank" rel="noopener">WhatsApp</a>.</p>
          </div>
        )}

        {step === 0 ? (
          <>
            <h2 className="font-display text-[1.9rem] leading-tight text-ink">Which menu would you like a price for?</h2>
            <p className="mt-1 text-stone">Pick a package, build your own menu, or let us suggest one.</p>
            <fieldset className="mt-6">
              <legend className="sr-only">Menu</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {packages.map((p) => option(p.slug, (
                  <>
                    <span className="relative block aspect-[16/9] overflow-hidden bg-sand">
                      {p.image && <img src={optimizedUrl(p.image, 640)} srcSet={stockSrcset(p.image)} sizes="(min-width: 640px) 320px, 100vw" alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />}
                      {p.featured && <span className="absolute left-3 top-3 rounded-full bg-gold px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-ink">Most booked</span>}
                    </span>
                    <span className="flex flex-1 flex-col p-4">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-deep">Package {p.number}</span>
                      <span className="mt-0.5 font-display text-2xl leading-tight text-ink">{p.name}</span>
                      <span className="mt-1 tnum text-sm text-stone"><strong className="text-ink">{formatPKR(p.pricePerHead)}</strong> per person · {p.minGuests}+ guests</span>
                      <span className="mt-2 line-clamp-2 text-sm text-umber">{p.items.slice(0, 5).join(', ')}{p.items.length > 5 ? '…' : ''}</span>
                    </span>
                  </>
                )))}
                {option('custom', (
                  <span className="flex flex-1 flex-col p-4 pr-12">
                    <UtensilsCrossed size={22} className="text-gold-deep" aria-hidden="true" />
                    <span className="mt-2 font-display text-2xl leading-tight text-ink">Build my own menu</span>
                    <span className="mt-1 text-sm text-stone">Choose each dish yourself in the menu builder.</span>
                  </span>
                ))}
                {option('', (
                  <span className="flex flex-1 flex-col p-4 pr-12">
                    <Sparkles size={22} className="text-gold-deep" aria-hidden="true" />
                    <span className="mt-2 font-display text-2xl leading-tight text-ink">Not sure yet</span>
                    <span className="mt-1 text-sm text-stone">Tell us your guests and budget, and we will suggest a menu.</span>
                  </span>
                ))}
              </div>
            </fieldset>

            {choice === 'custom' && (
              <div className="mt-5 rounded-2xl bg-sand/70 p-4">
                <p className="text-sm font-semibold text-ink">Your dishes</p>
                {dishes.length ? (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {dishes.map((x) => (
                      <li key={x} className="chip !pr-1.5">{x}
                        <button type="button" aria-label={`Remove ${x}`} className="inline-flex h-6 w-6 items-center justify-center text-stone hover:text-ink"
                          onClick={() => { const n = dishes.filter((y) => y !== x); setDishes(n); saveEvent({ customDishes: n }); }}><X size={13} /></button>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-1 text-sm text-stone">No dishes chosen yet. You can still continue and tell us in your message.</p>}
                <a href="/custom-menu" className="link-gold mt-3 inline-block text-sm font-semibold">{dishes.length ? 'Change dishes in the menu builder' : 'Open the menu builder'}</a>
              </div>
            )}

            <div className="mt-8 flex justify-end border-t border-line pt-6">
              <button type="submit" className="btn-ink w-full sm:w-auto">Continue<ArrowRight size={17} aria-hidden="true" /></button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-sand/70 px-4 py-3 text-sm">
              <p className="text-umber"><span className="text-stone">Menu:</span> <strong className="text-ink">{choiceLabel}</strong></p>
              <button type="button" className="link-gold font-semibold" onClick={() => { setStep(0); scrollTop(); }}>Change</button>
            </div>
            <h2 className="mt-6 font-display text-[1.9rem] leading-tight text-ink">Where should we send your quote?</h2>
            <p className="mt-1 text-stone">We usually reply on WhatsApp the same day.</p>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="qf-name" className="field-label">Full name <span className="text-gold-deep">*</span></label>
                <input id="qf-name" type="text" autoComplete="name" maxLength={120} className="field" value={d.name} onChange={(e) => set('name', e.target.value)} {...inv('name')} />
                <Err k="name" />
              </div>
              <div>
                <label htmlFor="qf-phone" className="field-label">WhatsApp number <span className="text-gold-deep">*</span></label>
                <input id="qf-phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={30} className="field tnum" placeholder="0323-8234457" value={d.phone} onChange={(e) => set('phone', e.target.value)} {...inv('phone')} />
                <Err k="phone" />
              </div>
              <div>
                <label htmlFor="qf-email" className="field-label">Email <span className="font-normal text-stone">(optional)</span></label>
                <input id="qf-email" type="email" autoComplete="email" maxLength={200} className="field" placeholder="For a copy of your request" value={d.email} onChange={(e) => set('email', e.target.value)} {...inv('email')} />
                <Err k="email" />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="qf-eventType" className="field-label">Event type <span className="text-gold-deep">*</span></label>
                <select id="qf-eventType" className="field" value={d.eventType} onChange={(e) => set('eventType', e.target.value)} {...inv('eventType')}>
                  <option value="">Select the type of event</option>
                  {eventTypes.map((t) => <option key={t}>{t}</option>)}
                </select>
                <Err k="eventType" />
              </div>
              <div className="sm:col-span-2" id="qf-guests" tabIndex={-1}>
                <GuestPicker value={d.guests} onChange={(n) => set('guests', n)} label="Number of guests *" />
                <Err k="guests" />
                {pkg && estimate ? (
                  <p className="mt-3 tnum text-sm text-umber">Estimate: {d.guests} × {formatPKR(pkg.pricePerHead)} = <strong className="text-ink">{formatPKR(estimate)}</strong>. Your quotation confirms the final price.</p>
                ) : null}
                {pkg && d.guests && d.guests < pkg.minGuests ? <p className="mt-1 text-sm text-gold-deep">This package is for {pkg.minGuests}+ guests. We will suggest options for your guest count.</p> : null}
              </div>
              <div>
                <label htmlFor="qf-eventDate" className="field-label">Event date <span className="font-normal text-stone">(optional)</span></label>
                <input id="qf-eventDate" type="date" min={today} className="field" value={d.eventDate} onChange={(e) => set('eventDate', e.target.value)} {...inv('eventDate')} />
                <Err k="eventDate" />
              </div>
              <div>
                <label htmlFor="qf-area" className="field-label">Area <span className="font-normal text-stone">(optional)</span></label>
                <input id="qf-area" type="text" maxLength={120} className="field" placeholder="e.g. DHA Phase 6" value={d.area} onChange={(e) => set('area', e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                {more || d.message ? (
                  <>
                    <label htmlFor="qf-message" className="field-label">Anything else we should know? <span className="font-normal text-stone">(optional)</span></label>
                    <textarea id="qf-message" rows={3} maxLength={2000} className="field" placeholder="Venue, serving style, budget, dietary needs…" value={d.message} onChange={(e) => set('message', e.target.value)} />
                  </>
                ) : (
                  <button type="button" className="link-gold text-sm font-semibold" onClick={() => setMore(true)}>+ Add a note (venue, budget, special requests)</button>
                )}
              </div>
              <div className="hidden" aria-hidden="true">
                <label htmlFor="qf-website">Leave this field empty</label>
                <input id="qf-website" type="text" tabIndex={-1} autoComplete="off" value={d.website} onChange={(e) => set('website', e.target.value)} />
              </div>
            </div>

            <div className="mt-8 flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
              <button type="button" className="btn border border-line text-umber hover:border-ink" onClick={() => { setStep(0); scrollTop(); }}><ArrowLeft size={17} aria-hidden="true" />Back</button>
              <button type="submit" className="btn-gold sm:min-w-60" disabled={sending} aria-busy={sending}>{sending ? 'Sending…' : 'Get my quote'}</button>
            </div>
            <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-stone"><Lock size={13} className="mt-0.5 shrink-0" aria-hidden="true" />We only use your details to reply about this event. See our <a href="/privacy" className="underline">privacy policy</a>.</p>
          </>
        )}
      </form>
    </div>
  );
}
