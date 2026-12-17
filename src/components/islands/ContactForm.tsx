import { useRef, useState, useEffect } from 'react';
import { Lock } from 'lucide-react';
import { normalizePkPhone } from '../../lib/shared/phone';
import { loadEvent, saveEvent } from '../../lib/client/event-store';
import { track } from '../../lib/client/track';
import { submitInquiry, saveLastInquiry, type FieldErrors } from '../../lib/client/inquiry';

interface Props { eventTypes: readonly string[] }

interface F { name: string; phone: string; email: string; eventType: string; guests: string; website: string }

/** The short form: five fields, one press. Menus and prices are on the quote form. */
export default function ContactForm({ eventTypes }: Props) {
  const [f, setF] = useState<F>({ name: '', phone: '', email: '', eventType: '', guests: '', website: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const startedAt = useRef(Date.now());
  const startedTracked = useRef(false);

  useEffect(() => {
    const e = loadEvent();
    setF((s) => ({ ...s, eventType: e.eventType ?? '', guests: e.guests ? String(e.guests) : '' }));
    startedAt.current = Date.now();
  }, []);

  const set = (k: keyof F, v: string) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrors((er) => { const n = { ...er }; delete n[k]; return n; });
    setFormError('');
    if (!startedTracked.current) { startedTracked.current = true; track('inquiry_started', { target: 'contact' }); }
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (sending) return;
    const guests = parseInt(f.guests, 10);
    const er: FieldErrors = {};
    if (f.name.trim().length < 2) er.name = 'Please enter your full name.';
    if (!normalizePkPhone(f.phone)) er.phone = 'Please enter a valid Pakistani number, e.g. 0323-8234457.';
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) er.email = 'Please enter a valid email address.';
    if (!f.eventType) er.eventType = 'Please choose the type of event.';
    if (!Number.isFinite(guests) || guests < 1) er.guests = 'Please enter the number of guests.';
    else if (guests > 20000) er.guests = 'Please check the number of guests.';
    setErrors(er);
    if (Object.keys(er).length) { requestAnimationFrame(() => document.getElementById(`cf-${Object.keys(er)[0]}`)?.focus()); return; }
    setSending(true); setFormError('');
    saveEvent({ eventType: f.eventType, guests });
    const r = await submitInquiry({ formType: 'contact', name: f.name, phone: f.phone, email: f.email, eventType: f.eventType, guests, city: 'Karachi', preferredContact: 'WhatsApp', customDishes: [], website: f.website }, startedAt.current);
    if (!r.ok) {
      setSending(false); setErrors(r.fieldErrors); setFormError(r.error);
      return;
    }
    saveLastInquiry({ reference: r.reference, formType: 'contact', name: f.name.trim(), eventType: f.eventType, guests, email: f.email || undefined, emailSent: r.emailSent });
    location.href = `/thank-you?ref=${encodeURIComponent(r.reference)}`;
  };

  const Err = ({ k }: { k: string }) => errors[k] ? <p id={`cf-${k}-err`} className="field-error" role="alert">{errors[k]}</p> : null;
  const inv = (k: string) => ({ 'aria-invalid': errors[k] ? true : undefined, 'aria-describedby': errors[k] ? `cf-${k}-err` : undefined });

  return (
    <form onSubmit={submit} noValidate className="rounded-[26px] border border-line bg-white p-5 shadow-[0_30px_60px_-40px_rgba(13,12,10,.5)] sm:p-8" aria-label="Contact form">
      <h2 className="font-display text-[1.9rem] leading-tight text-ink">Send us a message</h2>
      <p className="mt-1 text-stone">Five quick details and we will call or WhatsApp you back.</p>
      {formError && <p className="mt-5 rounded-xl border-l-[3px] border-red-800 bg-red-50 p-4 text-sm text-red-900" role="alert">{formError}</p>}
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="cf-name" className="field-label">Full name <span className="text-gold-deep">*</span></label>
          <input id="cf-name" type="text" autoComplete="name" maxLength={120} className="field" value={f.name} onChange={(e) => set('name', e.target.value)} {...inv('name')} />
          <Err k="name" />
        </div>
        <div>
          <label htmlFor="cf-phone" className="field-label">Phone or WhatsApp <span className="text-gold-deep">*</span></label>
          <input id="cf-phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={30} className="field tnum" placeholder="0323-8234457" value={f.phone} onChange={(e) => set('phone', e.target.value)} {...inv('phone')} />
          <Err k="phone" />
        </div>
        <div>
          <label htmlFor="cf-email" className="field-label">Email <span className="font-normal text-stone">(optional)</span></label>
          <input id="cf-email" type="email" autoComplete="email" maxLength={200} className="field" value={f.email} onChange={(e) => set('email', e.target.value)} {...inv('email')} />
          <Err k="email" />
        </div>
        <div>
          <label htmlFor="cf-eventType" className="field-label">Event type <span className="text-gold-deep">*</span></label>
          <select id="cf-eventType" className="field" value={f.eventType} onChange={(e) => set('eventType', e.target.value)} {...inv('eventType')}>
            <option value="">Select event</option>
            {eventTypes.map((t) => <option key={t}>{t}</option>)}
          </select>
          <Err k="eventType" />
        </div>
        <div>
          <label htmlFor="cf-guests" className="field-label">Number of guests <span className="text-gold-deep">*</span></label>
          <input id="cf-guests" type="number" inputMode="numeric" min={1} max={20000} className="field tnum" placeholder="e.g. 300" value={f.guests} onChange={(e) => set('guests', e.target.value)} {...inv('guests')} />
          <Err k="guests" />
        </div>
        <div className="hidden" aria-hidden="true">
          <label htmlFor="cf-website">Leave this field empty</label>
          <input id="cf-website" type="text" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set('website', e.target.value)} />
        </div>
      </div>
      <button type="submit" className="btn-gold mt-7 w-full" disabled={sending} aria-busy={sending}>{sending ? 'Sending…' : 'Send message'}</button>
      <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-stone"><Lock size={13} className="mt-0.5 shrink-0" aria-hidden="true" />We only use your details to reply about this event. See our <a href="/privacy" className="underline">privacy policy</a>.</p>
    </form>
  );
}
