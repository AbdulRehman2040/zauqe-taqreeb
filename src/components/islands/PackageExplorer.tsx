import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Check, Share2, X, ArrowRight, ZoomIn } from 'lucide-react';
import { menuCardSrc, menuCardSrcset, menuCardFull } from '../../lib/shared/images';
import GuestPicker from './GuestPicker';
import { estimate } from '../../lib/shared/pricing';
import { formatPKR } from '../../lib/shared/format';
import { buildWhatsAppMessage, whatsappUrl } from '../../lib/shared/whatsapp';
import { loadEvent, saveEvent, type EventDetails } from '../../lib/client/event-store';
import { track } from '../../lib/client/track';
import { packageShareAttrs } from '../../lib/shared/share';
import type { Pkg, Contact } from './types';

type Budget = 'all' | 'under-1000' | '1000-1200' | 'over-1200';
const BUDGETS: { id: Budget; label: string; test: (p: number) => boolean }[] = [
  { id: 'all', label: 'All budgets', test: () => true },
  { id: 'under-1000', label: 'Under Rs. 1,000', test: (p) => p < 1000 },
  { id: '1000-1200', label: 'Rs. 1,000 to 1,200', test: (p) => p >= 1000 && p <= 1200 },
  { id: 'over-1200', label: 'Above Rs. 1,200', test: (p) => p > 1200 },
];
const DISH_FILTERS = ['Biryani', 'Pulao', 'Karahi', 'Qorma', 'Tikka', 'Kebab', 'Kunna', 'Halwa', 'Kheer'];
const norm = (s: string) => s.toLowerCase().replace(/qurma/g, 'qorma');

interface Props { packages: Pkg[]; contact: Contact; businessName: string; siteUrl: string }

export default function PackageExplorer({ packages, contact, businessName }: Props) {
  const [guests, setGuests] = useState<number | undefined>(200);
  const [event, setEvent] = useState<EventDetails>({});
  const [query, setQuery] = useState('');
  const [budget, setBudget] = useState<Budget>('all');
  const [dishes, setDishes] = useState<string[]>([]);
  const [sort, setSort] = useState<'recommended' | 'price-asc' | 'price-desc'>('recommended');
  const [compare, setCompare] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [toast, setToast] = useState('');
  const ready = useRef(false);
  const calcTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const stored = loadEvent();
    setEvent(stored);
    const g = parseInt(params.get('guests') ?? '', 10);
    setGuests(Number.isFinite(g) && g > 0 ? g : stored.guests ?? 200);
    const c = (params.get('compare') ?? '').split(',').filter((s) => packages.some((p) => p.slug === s)).slice(0, 3);
    if (c.length) { setCompare(c); if (c.length > 1) setShowCompare(true); }
    if (params.get('q')) setQuery(params.get('q')!);
    ready.current = true;
  }, [packages]);

  useEffect(() => {
    if (!ready.current) return;
    const params = new URLSearchParams(location.search);
    guests ? params.set('guests', String(guests)) : params.delete('guests');
    compare.length ? params.set('compare', compare.join(',')) : params.delete('compare');
    query ? params.set('q', query) : params.delete('q');
    const qs = params.toString();
    history.replaceState(null, '', `${location.pathname}${qs ? `?${qs}` : ''}${location.hash}`);
  }, [guests, compare, query]);

  const changeGuests = (n: number | undefined) => {
    setGuests(n);
    if (n) {
      setEvent(saveEvent({ guests: n }));
      clearTimeout(calcTimer.current);
      calcTimer.current = window.setTimeout(() => track('calculator_used', { guests: n, target: 'packages' }), 900);
    }
  };

  const visible = useMemo(() => {
    const q = norm(query.trim());
    let list = packages.filter((p) => BUDGETS.find((b) => b.id === budget)!.test(p.pricePerHead));
    if (q) list = list.filter((p) => norm(`${p.name} ${p.items.join(' ')}`).includes(q));
    if (dishes.length) list = list.filter((p) => dishes.every((d) => norm(p.items.join(' ')).includes(norm(d))));
    if (sort === 'price-asc') list = [...list].sort((a, b) => a.pricePerHead - b.pricePerHead);
    if (sort === 'price-desc') list = [...list].sort((a, b) => b.pricePerHead - a.pricePerHead);
    return list;
  }, [packages, query, budget, dishes, sort]);

  const flash = (msg: string) => { setToast(msg); window.setTimeout(() => setToast(''), 2400); };
  const toggleCompare = (slug: string) => {
    setCompare((c) => {
      if (c.includes(slug)) return c.filter((s) => s !== slug);
      if (c.length >= 3) { flash('You can compare up to three packages.'); return c; }
      return [...c, slug];
    });
  };
  const waFor = (p: Pkg) => {
    const est = guests ? estimate(p.pricePerHead, guests, p.minGuests) : null;
    return whatsappUrl(contact.whatsapp, buildWhatsAppMessage({
      eventType: event.eventType, date: event.eventDate, guests, location: event.area,
      packageName: `${p.name} (${p.number})`, pricePerHead: p.pricePerHead, estimatedTotal: est?.total || undefined,
    }, businessName));
  };
  const shareAttrs = (p: Pkg) => packageShareAttrs(p, businessName, menuCardSrc(p.menuCard) || p.image, menuCardFull(p.menuCard));
  const comparing = packages.filter((p) => compare.includes(p.slug));
  const allDishes = useMemo(() => {
    const seen = new Map<string, string>();
    comparing.forEach((p) => p.items.forEach((i) => { const k = norm(i); if (!seen.has(k)) seen.set(k, i); }));
    return [...seen.entries()];
  }, [comparing]);

  const openCompare = () => {
    setShowCompare(true);
    track('package_compare', { target: compare.join(','), guests });
    requestAnimationFrame(() => document.getElementById('compare')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  return (
    <div>
      {/* Calculator & filters */}
      <div className="card-line p-5 sm:p-7">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-10">
          <div>
            <GuestPicker value={guests} onChange={changeGuests} label="How many guests are you expecting?" />
            <p className="mt-3 text-sm text-stone">Every package below shows its estimated total for {guests ? <strong className="tnum text-ink">{guests} guests</strong> : 'your guest count'}.</p>
          </div>
          <div className="space-y-4">
            <div>
              <label htmlFor="pkg-search" className="field-label">Search by dish</label>
              <div className="relative">
                <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone" aria-hidden="true" />
                <input id="pkg-search" type="search" className="field pl-10" placeholder="e.g. karahi, halwa, tikka" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pkg-budget" className="field-label">Budget per head</label>
                <select id="pkg-budget" className="field" value={budget} onChange={(e) => setBudget(e.target.value as Budget)}>
                  {BUDGETS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="pkg-sort" className="field-label">Sort</label>
                <select id="pkg-sort" className="field" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                  <option value="recommended">Recommended</option>
                  <option value="price-asc">Price: low to high</option>
                  <option value="price-desc">Price: high to low</option>
                </select>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-6 border-t border-line pt-5">
          <p className="field-label">Must include</p>
          <div className="flex flex-wrap gap-2">
            {DISH_FILTERS.map((d) => {
              const on = dishes.includes(d);
              return (
                <button key={d} type="button" className="chip" aria-pressed={on} onClick={() => setDishes((x) => (on ? x.filter((y) => y !== d) : [...x, d]))}>
                  {on && <Check size={14} aria-hidden="true" />}{d}
                </button>
              );
            })}
            {(dishes.length > 0 || query || budget !== 'all') && (
              <button type="button" className="px-2 text-sm font-semibold text-gold-deep underline underline-offset-4" onClick={() => { setDishes([]); setQuery(''); setBudget('all'); }}>Clear filters</button>
            )}
          </div>
        </div>
      </div>

      <div id="results" className="scroll-mt-28 pt-10">
        <p className="mb-5 text-sm text-stone" aria-live="polite">{visible.length === packages.length ? `All ${packages.length} packages` : `${visible.length} of ${packages.length} packages match`}</p>
        {visible.length === 0 ? (
          <div className="card-line p-10 text-center">
            <p className="font-display text-2xl text-ink">No package matches those filters.</p>
            <p className="mt-2 text-stone">Clear a filter, or build your own menu with exactly the dishes you want.</p>
            <a href="/custom-menu" className="btn-ink mt-6">Build a custom menu</a>
          </div>
        ) : (
          <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((p) => {
              const est = guests ? estimate(p.pricePerHead, guests, p.minGuests) : null;
              const inCompare = compare.includes(p.slug);
              return (
                <li key={p.slug} className="flex flex-col overflow-hidden rounded-[26px] border border-line bg-white shadow-[0_24px_50px_-36px_rgba(13,12,10,.55)] transition hover:-translate-y-1">
                  {p.menuCard ? (
                    <div className="relative">
                    <a href={menuCardFull(p.menuCard)} data-menu-zoom data-title={`${p.name} menu card`} data-alt={`${p.name} package menu card: ${p.items.join(', ')}`} data-package={p.slug} className="group relative block bg-charcoal p-3 sm:p-4" aria-label={`View the ${p.name} menu card full size`}>
                      <img src={menuCardSrc(p.menuCard)} srcSet={menuCardSrcset(p.menuCard)} sizes="(min-width:1280px) 380px, (min-width:768px) 45vw, 90vw" alt={`${p.name} package menu card: ${p.items.join(', ')}`} loading="lazy" decoding="async" width={640} height={853} className="aspect-[3/4] w-full rounded-[14px] object-cover transition duration-500 group-hover:scale-[1.015]" />
                      {p.featured && <span className="absolute right-6 top-6 rounded-full bg-gold px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-ink shadow-lg">Featured</span>}
                      <span className="absolute bottom-6 right-6 inline-flex items-center gap-1.5 rounded-full bg-black/75 px-3 py-1.5 text-[12px] font-semibold text-gold-soft backdrop-blur"><ZoomIn size={14} aria-hidden="true" />Tap to enlarge</span>
                    </a>
                    <button type="button" {...shareAttrs(p)} className="share-pill absolute left-6 top-6 z-10" aria-label={`Share the ${p.name} package`}><Share2 size={14} aria-hidden="true" />Share</button>
                    </div>
                  ) : (
                    <a href={`/packages/${p.slug}${guests ? `?guests=${guests}` : ''}`} className="img-zoom relative block aspect-[16/10] overflow-hidden bg-sand">
                      <img src={p.image} alt={`${p.highlights[0] ?? p.name}, one of the dishes in the ${p.name} package`} loading="lazy" width={640} height={400} className="h-full w-full object-cover" />
                      {p.featured && <span className="absolute left-3 top-3 rounded-full bg-gold px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-ink">Featured</span>}
                    </a>
                  )}
                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="eyebrow">Package {p.number}</p>
                        <h3 className="mt-1 font-display text-[1.9rem] font-medium leading-none text-ink"><a href={`/packages/${p.slug}`} className="hover:text-gold-deep">{p.name}</a></h3>
                      </div>
                      <p className="text-right"><span className="tnum block font-display text-[1.9rem] font-semibold leading-none text-ink">{formatPKR(p.pricePerHead)}</span><span className="text-xs text-stone">per person</span></p>
                    </div>
                    <ul className="mt-5 grid grid-cols-1 gap-x-4 gap-y-1.5 text-[0.95rem] text-umber sm:grid-cols-2">
                      {p.items.map((i) => <li key={i} className="flex gap-2"><span className="mt-[0.6em] h-1 w-1 shrink-0 rounded-full bg-gold" aria-hidden="true" />{i}</li>)}
                    </ul>
                    <div className="mt-auto pt-6">
                      <div className="border-t border-dashed border-line pt-4">
                        {est && est.total > 0 ? (
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-sm text-stone tnum">{est.guests} guests × {formatPKR(p.pricePerHead)}</span>
                            <span className="tnum text-lg font-semibold text-ink">{formatPKR(est.total)}</span>
                          </div>
                        ) : <p className="text-sm text-stone">Choose a guest count to see the estimate.</p>}
                        {est?.belowMinimum && <p className="mt-2 text-[0.82rem] leading-snug text-gold-deep">This package is for {p.minGuests}+ guests. For a smaller event, ask us and we will suggest the right menu.</p>}
                        <p className="mt-1 text-xs text-stone">Minimum {p.minGuests} guests · estimate only</p>
                      </div>
                      <a href={waFor(p)} target="_blank" rel="noopener" data-track="whatsapp_click" data-target="package-card" data-package={p.slug} data-guests={guests} className="btn-wa mt-4 w-full">Get This Quote on WhatsApp</a>
                      <div className="mt-2 grid grid-cols-[1fr_auto_auto] gap-2">
                        <a href={`/quote?package=${p.slug}`} className="btn-outline btn-sm whitespace-nowrap !px-3" onClick={() => saveEvent({ packageSlug: p.slug })}>Request quotation</a>
                        <button type="button" className={`btn-sm btn border ${inCompare ? 'border-ink bg-ink text-ivory' : 'border-line text-umber hover:border-ink'}`} aria-pressed={inCompare} onClick={() => toggleCompare(p.slug)}>
                          {inCompare ? <Check size={16} aria-hidden="true" /> : null}Compare
                        </button>
                        <button type="button" className="btn-sm btn border border-line text-umber hover:border-ink" {...shareAttrs(p)} aria-label={`Share the ${p.name} package`}><Share2 size={16} aria-hidden="true" /></button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {showCompare && comparing.length > 1 && (
        <section id="compare" aria-labelledby="compare-h" className="mt-16 scroll-mt-24">
          <div className="flex items-end justify-between gap-4">
            <div><p className="eyebrow">Side by side</p><h2 id="compare-h" className="mt-2 font-display text-4xl text-ink">Compare packages</h2></div>
            <button type="button" className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone hover:text-ink" onClick={() => { setShowCompare(false); setCompare([]); }}><X size={16} aria-hidden="true" />Close</button>
          </div>
          <div className="mt-6 overflow-x-auto rounded-[22px] border border-line bg-white">
            <table className="w-full min-w-[560px] border-collapse text-left text-[0.95rem]">
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="w-44 p-4 text-xs font-semibold uppercase tracking-[0.14em] text-stone">Package</th>
                  {comparing.map((p) => (
                    <th key={p.slug} scope="col" className="p-4 align-bottom">
                      <span className="eyebrow block">No. {p.number}</span>
                      <span className="font-display text-2xl font-medium text-ink">{p.name}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-line bg-ivory/60"><th scope="row" className="p-4 text-sm font-medium text-stone">Price per head</th>{comparing.map((p) => <td key={p.slug} className="tnum p-4 font-semibold text-ink">{formatPKR(p.pricePerHead)}</td>)}</tr>
                <tr className="border-b border-line bg-ivory/60"><th scope="row" className="p-4 text-sm font-medium text-stone">{guests ? `Estimate for ${guests}` : 'Estimate'}</th>{comparing.map((p) => <td key={p.slug} className="tnum p-4 font-semibold text-ink">{guests ? formatPKR(guests * p.pricePerHead) : '–'}</td>)}</tr>
                <tr className="border-b border-line"><th scope="row" className="p-4 text-sm font-medium text-stone">Minimum guests</th>{comparing.map((p) => <td key={p.slug} className="tnum p-4">{p.minGuests}</td>)}</tr>
                {allDishes.map(([k, label]) => (
                  <tr key={k} className="border-b border-line last:border-0">
                    <th scope="row" className="p-4 text-sm font-normal text-umber">{label}</th>
                    {comparing.map((p) => (
                      <td key={p.slug} className="p-4">{p.items.some((i) => norm(i) === k) ? <Check size={18} className="text-gold-deep" aria-label="Included" /> : <span className="text-line" aria-label="Not included">–</span>}</td>
                    ))}
                  </tr>
                ))}
                <tr><td className="p-4" />{comparing.map((p) => (
                  <td key={p.slug} className="p-4"><a href={waFor(p)} target="_blank" rel="noopener" data-track="whatsapp_click" data-target="compare" data-package={p.slug} className="btn-wa btn-sm w-full">WhatsApp quote</a></td>
                ))}</tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {compare.length > 0 && !(showCompare && comparing.length > 1) && (
        <div className="fixed inset-x-3 bottom-[88px] z-30 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-full bg-charcoal px-4 py-3 text-ivory shadow-2xl lg:bottom-6">
          <span className="text-sm">{compare.length === 1 ? 'Pick one more package to compare' : `${compare.length} packages selected`}</span>
          <div className="flex items-center gap-2">
            <button type="button" className="text-sm text-ivory/60 hover:text-ivory" onClick={() => setCompare([])}>Clear</button>
            <button type="button" disabled={compare.length < 2} className="btn-gold btn-sm" onClick={openCompare}>Compare<ArrowRight size={16} aria-hidden="true" /></button>
          </div>
        </div>
      )}
      {toast && <div role="status" className="fixed left-1/2 top-24 z-[80] -translate-x-1/2 rounded-full bg-ink px-4 py-2.5 text-sm text-ivory shadow-xl">{toast}</div>}
    </div>
  );
}
