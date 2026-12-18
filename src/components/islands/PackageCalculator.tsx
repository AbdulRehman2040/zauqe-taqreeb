import { useEffect, useRef, useState } from 'react';
import { Share2, Link2, Download, Printer } from 'lucide-react';
import GuestPicker from './GuestPicker';
import { estimate } from '../../lib/shared/pricing';
import { formatPKR } from '../../lib/shared/format';
import { buildWhatsAppMessage, whatsappUrl } from '../../lib/shared/whatsapp';
import { loadEvent, saveEvent, type EventDetails } from '../../lib/client/event-store';
import { track } from '../../lib/client/track';
import { copyText } from './shareLink';
import { packageShareAttrs } from '../../lib/shared/share';
import { menuCardSrc, menuCardFull } from '../../lib/shared/images';
import type { Pkg, Contact } from './types';

interface Props { pkg: Pkg; contacts: Contact[]; businessName: string; siteUrl: string }

export default function PackageCalculator({ pkg, contacts, businessName, siteUrl }: Props) {
  const [guests, setGuests] = useState<number | undefined>(pkg.minGuests);
  const [event, setEvent] = useState<EventDetails>({});
  const [toast, setToast] = useState('');
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const stored = loadEvent();
    setEvent(stored);
    const g = parseInt(new URLSearchParams(location.search).get('guests') ?? '', 10);
    setGuests(Number.isFinite(g) && g > 0 ? g : stored.guests ?? pkg.minGuests);
    track('package_view', { packageSlug: pkg.slug });
  }, [pkg]);

  const change = (n: number | undefined) => {
    setGuests(n);
    if (n) {
      setEvent(saveEvent({ guests: n }));
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => track('calculator_used', { guests: n, packageSlug: pkg.slug }), 900);
      const u = new URL(location.href); u.searchParams.set('guests', String(n)); history.replaceState(null, '', u);
    }
  };
  const est = guests ? estimate(pkg.pricePerHead, guests, pkg.minGuests) : null;
  const url = `${siteUrl}/packages/${pkg.slug}${guests ? `?guests=${guests}` : ''}`;
  const flash = (m: string) => { setToast(m); window.setTimeout(() => setToast(''), 2200); };
  const message = buildWhatsAppMessage({
    eventType: event.eventType, date: event.eventDate, guests, location: event.area,
    packageName: `${pkg.name} (${pkg.number})`, pricePerHead: pkg.pricePerHead, estimatedTotal: est?.total || undefined,
  }, businessName);

  return (
    <div className="rounded-[26px] border border-line bg-white p-6 shadow-[0_30px_60px_-40px_rgba(13,12,10,.5)] sm:p-7">
      <GuestPicker value={guests} onChange={change} />
      <dl className="mt-6 space-y-2 border-t border-line pt-5 text-[0.95rem]">
        <div className="flex justify-between"><dt className="text-stone">Price per person</dt><dd className="tnum font-medium text-ink">{formatPKR(pkg.pricePerHead)}</dd></div>
        <div className="flex justify-between"><dt className="text-stone">Guests</dt><dd className="tnum font-medium text-ink">{guests ?? '–'}</dd></div>
        <div className="flex items-baseline justify-between border-t border-dashed border-line pt-3">
          <dt className="font-semibold text-ink">Estimated total</dt>
          <dd className="tnum font-display text-3xl font-semibold text-ink" aria-live="polite">{est && est.total ? formatPKR(est.total) : '–'}</dd>
        </div>
      </dl>
      {est?.belowMinimum && (
        <p className="mt-3 bg-sand px-3 py-2.5 text-[0.85rem] leading-snug text-umber">This package is priced for a minimum of {pkg.minGuests} guests. For {est.guests} guests, send us your details and we will suggest the best option.</p>
      )}
      <p className="mt-3 text-xs leading-relaxed text-stone">This is an estimate. The final price depends on the date, venue, menu changes and service requirements, and is confirmed in your quotation.</p>
      <div className="mt-5 space-y-2">
        <a href={whatsappUrl(contacts[0].whatsapp, message)} target="_blank" rel="noopener" data-track="whatsapp_click" data-target="package-detail" data-package={pkg.slug} data-guests={guests} className="btn-wa w-full">Get This Quote on WhatsApp</a>
        <a href={`/quote?package=${pkg.slug}`} onClick={() => saveEvent({ packageSlug: pkg.slug })} className="btn-ink w-full">Request a written quotation</a>
      </div>
      {contacts[1] && (
        <p className="mt-3 text-center text-xs text-stone">or WhatsApp <a className="link-gold" href={whatsappUrl(contacts[1].whatsapp, message)} target="_blank" rel="noopener" data-track="whatsapp_click" data-target="package-detail-secondary" data-package={pkg.slug}>{contacts[1].name}</a></p>
      )}
      <div className="mt-5 grid grid-cols-2 gap-2 border-t border-line pt-5 sm:grid-cols-4 lg:grid-cols-2">
        <button type="button" className="btn-sm btn border border-line text-umber hover:border-ink" {...packageShareAttrs(pkg, businessName, menuCardSrc(pkg.menuCard) || pkg.image, menuCardFull(pkg.menuCard))}><Share2 size={15} aria-hidden="true" />Share</button>
        <button type="button" className="btn-sm btn border border-line text-umber hover:border-ink" onClick={async () => { if ((await copyText(url)) === 'copied') flash('Link copied'); track('package_share', { packageSlug: pkg.slug, target: 'copy' }); }}><Link2 size={15} aria-hidden="true" />Copy link</button>
        {pkg.menuCard && <a href={pkg.menuCard} download={`${businessName}-${pkg.name}-menu.jpg`} className="btn-sm btn border border-line text-umber hover:border-ink" data-track="package_download" data-target="menu-card" data-package={pkg.slug}><Download size={15} aria-hidden="true" />Menu card</a>}
        <button type="button" className="btn-sm btn border border-line text-umber hover:border-ink" onClick={() => { track('package_download', { packageSlug: pkg.slug, target: 'print' }); window.print(); }}><Printer size={15} aria-hidden="true" />Print menu</button>
      </div>
      {toast && <div role="status" className="fixed left-1/2 top-24 z-[80] -translate-x-1/2 rounded-full bg-ink px-4 py-2.5 text-sm text-ivory shadow-xl">{toast}</div>}
    </div>
  );
}
