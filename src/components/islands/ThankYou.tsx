import { Fragment, useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { formatPKR, formatDate, shortName } from '../../lib/shared/format';
import { buildWhatsAppMessage, whatsappUrl } from '../../lib/shared/whatsapp';
import { loadLastInquiry, type LastInquiry } from '../../lib/client/inquiry';
import { track } from '../../lib/client/track';
import type { Contact } from './types';

interface Props { reference: string; contacts: Contact[]; businessName: string }

/** The page every quote and contact request lands on. Details come from this browser tab only. */
export default function ThankYou({ reference, contacts, businessName }: Props) {
  const [d, setD] = useState<LastInquiry | null>(null);
  useEffect(() => {
    const last = loadLastInquiry();
    if (last && (!reference || last.reference === reference)) setD(last);
  }, [reference]);

  const ref = d?.reference ?? reference;
  const isQuote = d?.formType !== 'contact';
  const isQuick = d?.formType === 'quick';
  const message = buildWhatsAppMessage({
    reference: ref || undefined, name: d?.name, eventType: d?.eventType, guests: d?.guests, date: d?.eventDate, location: d?.area,
    packageName: d?.packageName, pricePerHead: d?.pricePerHead, estimatedTotal: d?.estimatedAmount, dishes: d?.dishes, notes: d?.message,
  }, businessName);
  const rows: [string, string | undefined][] = d ? [
    ['Event', d.eventType], ['Guests', String(d.guests)],
    ['Date', d.eventDate ? formatDate(`${d.eventDate}T12:00:00+05:00`) : undefined], ['Area', d.area],
    ['Menu', d.packageName ? `${d.packageName}${d.pricePerHead ? ` · ${formatPKR(d.pricePerHead)} per person` : ''}` : d.dishes?.length ? `Your own menu: ${d.dishes.join(', ')}` : isQuote ? 'We will suggest one' : undefined],
    ['Estimate', d.estimatedAmount ? `${formatPKR(d.estimatedAmount)} (your quotation confirms the price)` : undefined],
  ] : [];

  return (
    <div className="rounded-[26px] border border-line bg-white p-6 shadow-[0_30px_60px_-40px_rgba(13,12,10,.5)] sm:p-10" role="status" aria-live="polite">
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-onyx text-gold-soft"><Check size={28} aria-hidden="true" /></span>
      <h1 className="mt-5 font-display text-4xl leading-tight text-ink sm:text-5xl">{d?.name ? `Thank you, ${d.name.split(/\s+/)[0]}` : 'Thank you'}</h1>
      <p className="mt-3 text-lg text-stone">{isQuick ? 'We have your quote request. Our team will call you back within 2 to 3 hours.' : isQuote ? 'We have your quote request.' : 'We have your message.'}{ref ? <> Your reference is <strong className="tnum whitespace-nowrap text-ink">{ref}</strong>.</> : null}</p>

      <ol className="mt-7 space-y-3 border-y border-line py-6 text-umber">
        <li className="flex gap-3"><span className="tnum grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gold text-sm font-bold text-ink">1</span><span>{isQuick ? 'Our team checks your date and calls you back within 2 to 3 hours with your quotation.' : <>Our team checks your date and {isQuote ? 'prepares your quotation' : 'gets back to you'}, usually the same day.</>}</span></li>
        <li className="flex gap-3"><span className="tnum grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gold text-sm font-bold text-ink">2</span><span>We contact you on WhatsApp or by phone to confirm the menu and price.</span></li>
        <li className="flex gap-3"><span className="tnum grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gold text-sm font-bold text-ink">3</span><span>Your date is booked once you confirm and pay the advance.</span></li>
      </ol>

      {rows.some(([, v]) => v) && (
        <dl className="mt-6 grid gap-x-6 gap-y-2 text-[0.95rem] sm:grid-cols-[120px_1fr]">
          {rows.filter(([, v]) => v).map(([k, v]) => (<Fragment key={k}><dt className="text-stone">{k}</dt><dd className="text-ink">{v}</dd></Fragment>))}
        </dl>
      )}
      {d?.email && <p className="mt-4 text-sm text-stone">{d.emailSent ? `A copy is on its way to ${d.email}.` : `We will also send a copy to ${d.email}.`}</p>}

      <div className="mt-8 rounded-2xl bg-onyx p-5 text-ivory sm:p-6">
        <p className="font-display text-2xl text-gold-soft">Want an answer faster?</p>
        <p className="mt-1 text-sm text-ivory/75">Send us your reference on WhatsApp and we will pick it up straight away.</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {contacts.map((c) => (
            <a key={c.whatsapp} href={whatsappUrl(c.whatsapp, message)} target="_blank" rel="noopener" className="btn-wa"
              onClick={() => track('whatsapp_click', { target: 'thank-you', leadReference: ref || undefined })}>WhatsApp {shortName(c.name)}</a>
          ))}
        </div>
      </div>
      <div className="mt-6 flex flex-wrap gap-3 text-sm font-semibold">
        <a href="/packages" className="link-gold">See all packages</a>
        <a href="/gallery" className="link-gold">See our events</a>
        <a href="/" className="link-gold">Back to home</a>
      </div>
    </div>
  );
}
