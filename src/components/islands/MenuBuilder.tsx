import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, X, ChevronUp } from 'lucide-react';
import GuestPicker from './GuestPicker';
import { formatPKR } from '../../lib/shared/format';
import { buildWhatsAppMessage, whatsappUrl } from '../../lib/shared/whatsapp';
import { loadEvent, saveEvent } from '../../lib/client/event-store';
import { track } from '../../lib/client/track';
import type { DishItem, Cat, Contact } from './types';

interface Props { dishes: DishItem[]; categories: Cat[]; eventTypes: readonly string[]; contact: Contact; businessName: string }

export default function MenuBuilder({ dishes, categories, eventTypes, contact, businessName }: Props) {
  const [selected, setSelected] = useState<string[]>([]);
  const [guests, setGuests] = useState<number | undefined>(undefined);
  const [eventType, setEventType] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [area, setArea] = useState('');
  const [active, setActive] = useState(categories[0]?.slug ?? '');
  const [sheet, setSheet] = useState(false);
  const started = useRef(false);
  const loaded = useRef(false);

  useEffect(() => {
    const e = loadEvent();
    const known = new Set(dishes.map((d) => d.name));
    setSelected((e.customDishes ?? []).filter((n) => known.has(n)));
    setGuests(e.guests); setEventType(e.eventType ?? ''); setEventDate(e.eventDate ?? ''); setArea(e.area ?? '');
    started.current = (e.customDishes ?? []).length > 0;
    loaded.current = true;
  }, [dishes]);

  useEffect(() => {
    if (!loaded.current) return;
    saveEvent({ customDishes: selected, guests, eventType: eventType || undefined, eventDate: eventDate || undefined, area: area || undefined });
  }, [selected, guests, eventType, eventDate, area]);

  const byCat = useMemo(() => categories.map((c) => ({ ...c, dishes: dishes.filter((d) => d.category === c.slug) })).filter((c) => c.dishes.length), [categories, dishes]);

  const toggle = (name: string) => {
    if (!started.current) { started.current = true; track('custom_menu_started'); }
    setSelected((s) => (s.includes(name) ? s.filter((x) => x !== name) : [...s, name]));
  };
  const selectedDishes = dishes.filter((d) => selected.includes(d.name));
  const allPriced = selectedDishes.length > 0 && selectedDishes.every((d) => typeof d.pricePerPerson === 'number' && d.pricePerPerson > 0);
  const perPerson = allPriced ? selectedDishes.reduce((s, d) => s + (d.pricePerPerson ?? 0), 0) : 0;

  const message = buildWhatsAppMessage({ eventType: eventType || undefined, date: eventDate || undefined, guests, location: area || undefined, dishes: selected }, businessName);
  const finish = (target: string) => track('custom_menu_completed', { guests, target, value: selected.length });

  const summary = (compact = false) => (
    <div>
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-[1.75rem] text-ivory">Your menu</h2>
        <span className="tnum text-sm text-ivory/60">{selected.length} {selected.length === 1 ? 'dish' : 'dishes'}</span>
      </div>
      {selected.length === 0 ? (
        <p className="mt-4 text-sm leading-relaxed text-ivory/60">Tap dishes to add them. Your selection is saved on this device, so you can come back to it.</p>
      ) : (
        <div className={`mt-4 space-y-4 overflow-y-auto pr-1 ${compact ? 'max-h-[40vh]' : 'max-h-[42vh]'}`}>
          {byCat.map((c) => {
            const chosen = c.dishes.filter((d) => selected.includes(d.name));
            if (!chosen.length) return null;
            return (
              <div key={c.slug}>
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-gold">{c.name}</p>
                <ul className="mt-1.5 space-y-1">
                  {chosen.map((d) => (
                    <li key={d.slug} className="flex items-center justify-between gap-2 text-[0.95rem] text-ivory">
                      <span>{d.name}</span>
                      <button type="button" onClick={() => toggle(d.name)} className="inline-flex h-8 w-8 items-center justify-center text-ivory/50 hover:text-ivory" aria-label={`Remove ${d.name}`}><X size={15} /></button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
      <div className="mt-5 space-y-3 border-t border-white/10 pt-5">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor={`mb-type${compact ? '-m' : ''}`} className="field-label !text-ivory/60">Event</label>
            <select id={`mb-type${compact ? '-m' : ''}`} className="field field-dark !py-2.5" value={eventType} onChange={(e) => setEventType(e.target.value)}>
              <option value="">Select</option>
              {eventTypes.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`mb-date${compact ? '-m' : ''}`} className="field-label !text-ivory/60">Date</label>
            <input id={`mb-date${compact ? '-m' : ''}`} type="date" min={new Date().toISOString().slice(0, 10)} className="field field-dark !py-2.5" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
          </div>
        </div>
        <GuestPicker value={guests} onChange={setGuests} tone="dark" />
        <p className="text-sm leading-relaxed text-ivory/60">
          {allPriced && guests
            ? <>Indicative food cost: <strong className="tnum text-gold-soft">{formatPKR(perPerson)}</strong> per person, about <strong className="tnum text-gold-soft">{formatPKR(perPerson * guests)}</strong> for {guests} guests. We confirm the final price in your quotation.</>
            : 'Custom menus are priced by our team. Send your menu and we will reply with a quotation.'}
        </p>
      </div>
      <div className="mt-5 grid gap-2">
        <a href={selected.length ? whatsappUrl(contact.whatsapp, message) : undefined} aria-disabled={!selected.length} target="_blank" rel="noopener"
          onClick={(e) => { if (!selected.length) { e.preventDefault(); return; } finish('whatsapp'); }}
          data-track="whatsapp_click" data-target="menu-builder"
          className={`btn-wa w-full ${selected.length ? '' : 'pointer-events-none opacity-50'}`}>Send My Menu on WhatsApp</a>
        <a href="/contact?menu=1#quote" onClick={(e) => { if (!selected.length) { e.preventDefault(); return; } finish('quote-form'); }} aria-disabled={!selected.length}
          className={`btn-gold w-full ${selected.length ? '' : 'pointer-events-none opacity-50'}`}>Request a Quote</a>
        {selected.length > 0 && <button type="button" onClick={() => setSelected([])} className="py-2 text-sm text-ivory/50 hover:text-ivory">Clear selection</button>}
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0">
        <nav aria-label="Menu categories" className="no-scrollbar sticky top-[72px] z-20 -mx-5 flex gap-1 overflow-x-auto border-b border-line bg-ivory/95 px-5 py-3 backdrop-blur sm:mx-0 sm:px-0">
          {byCat.map((c) => {
            const count = c.dishes.filter((d) => selected.includes(d.name)).length;
            return (
              <a key={c.slug} href={`#cat-${c.slug}`} onClick={() => setActive(c.slug)}
                className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${active === c.slug ? 'bg-maroon text-gold-soft' : 'text-umber hover:bg-sand'}`}>
                {c.name}{count > 0 && <span className="tnum ml-1.5 text-gold">{count}</span>}
              </a>
            );
          })}
        </nav>
        <div className="space-y-14 pt-8">
          {byCat.map((c, ci) => (
            <section key={c.slug} id={`cat-${c.slug}`} className="scroll-mt-36" aria-labelledby={`h-${c.slug}`}>
              <div className="flex items-baseline gap-4">
                <span className="tnum font-display text-xl text-gold-deep">{String(ci + 1).padStart(2, '0')}</span>
                <h2 id={`h-${c.slug}`} className="font-display text-[2rem] font-medium text-ink">{c.name}</h2>
              </div>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {c.dishes.map((d) => {
                  const on = selected.includes(d.name);
                  return (
                    <li key={d.slug}>
                      <button type="button" aria-pressed={on} onClick={() => toggle(d.name)}
                        className={`group flex w-full items-center gap-4 rounded-2xl border p-3 text-left transition ${on ? 'border-gold bg-white shadow-[0_0_0_2px_var(--color-gold)]' : 'border-line bg-white/60 hover:border-gold'}`}>
                        <img src={d.image} alt="" width={96} height={72} loading="lazy" className="h-[72px] w-[72px] shrink-0 rounded-full object-cover" />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium text-ink">{d.name}</span>
                          {d.description && <span className="mt-0.5 block text-[0.84rem] leading-snug text-stone">{d.description}</span>}
                          {typeof d.pricePerPerson === 'number' && d.pricePerPerson > 0 && <span className="tnum mt-1 block text-xs font-semibold text-gold-deep">{formatPKR(d.pricePerPerson)} per person</span>}
                        </span>
                        <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition ${on ? 'border-maroon bg-maroon text-gold-soft' : 'border-line text-stone group-hover:border-gold'}`} aria-hidden="true">
                          {on ? <Check size={17} /> : <Plus size={17} />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>

      <aside className="hidden lg:block" aria-label="Your menu">
        <div className="marble sticky top-24 p-6 text-ivory">{summary()}</div>
      </aside>

      {/* Mobile summary */}
      <div className="lg:hidden">
        <button type="button" onClick={() => setSheet(true)} className="fixed inset-x-3 bottom-[88px] z-30 flex items-center justify-between rounded-full bg-charcoal px-5 py-3.5 text-ivory shadow-2xl">
          <span className="text-sm font-semibold">{selected.length ? `Your menu · ${selected.length} ${selected.length === 1 ? 'dish' : 'dishes'}` : 'Your menu is empty'}</span>
          <span className="inline-flex items-center gap-1 text-sm text-gold">Review <ChevronUp size={16} aria-hidden="true" /></span>
        </button>
        {sheet && (
          <div className="fixed inset-0 z-[75] flex items-end bg-black/50" onClick={() => setSheet(false)}>
            <div role="dialog" aria-modal="true" aria-label="Your menu" className="marble max-h-[92dvh] w-full overflow-y-auto p-5 pb-8 text-ivory" onClick={(e) => e.stopPropagation()}>
              <div className="mb-2 flex justify-end"><button type="button" onClick={() => setSheet(false)} className="inline-flex h-10 w-10 items-center justify-center" aria-label="Close"><X size={22} /></button></div>
              {summary(true)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
