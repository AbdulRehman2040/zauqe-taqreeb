import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Download, List, Plus, Search } from 'lucide-react';
import { api, errText, formatPKR, formatShortDate, displayPkPhone, inputDate, allowed } from './lib';
import { Badge, Empty, PageHead, Pager, Spinner } from './ui';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const KEYS = ['q', 'status', 'payment', 'from', 'to', 'sort', 'view', 'month'] as const;

export default function BookingsList({ statuses, paymentStatuses }: { statuses: string[]; paymentStatuses: string[] }) {
  const initial = useMemo(() => {
    const p = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
    const o = Object.fromEntries(KEYS.map((k) => [k, p.get(k) ?? ''])) as Record<(typeof KEYS)[number], string>;
    if (!o.month) o.month = inputDate(new Date()).slice(0, 7);
    if (!o.status && !p.has('status')) o.status = '';
    return o;
  }, []);
  const [f, setF] = useState(initial);
  const [q, setQ] = useState(initial.q);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Any>(null);
  const [error, setError] = useState('');
  const calendar = f.view === 'calendar';

  const query = useMemo(() => {
    const p = new URLSearchParams();
    for (const k of KEYS) if (f[k] && k !== 'view' && (k !== 'month' || calendar) && (!calendar || !['from', 'to', 'sort'].includes(k))) p.set(k, f[k]);
    if (!f.from && !f.to && !calendar && !f.sort && !f.q && !f.status && !f.payment) p.set('from', inputDate(new Date())); // default: upcoming
    return p;
  }, [f, calendar]);

  useEffect(() => {
    const u = new URLSearchParams(); for (const k of KEYS) if (f[k] && (k !== 'month' || calendar)) u.set(k, f[k]);
    history.replaceState(null, '', `${location.pathname}${u.size ? `?${u}` : ''}`);
    let live = true; setError(''); setData(null);
    api(`/api/admin/bookings?${query}&page=${page}${calendar ? '' : ''}`).then((d) => live && setData(d)).catch((e) => live && setError(errText(e)));
    return () => { live = false; };
  }, [query, page, calendar, f]);

  const set = (k: (typeof KEYS)[number], v: string) => { setPage(1); setF((x) => ({ ...x, [k]: v })); };
  const shiftMonth = (n: number) => { const [y, m] = f.month.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); set('month', d.toISOString().slice(0, 7)); };
  const showingUpcoming = query.get('from') === inputDate(new Date()) && !f.from;

  return (
    <div>
      <PageHead title="Bookings" sub="Confirmed and tentative events, with their menu, price and payments." actions={<>
        {allowed('leads.export') && <a className="adm-btn" href={`/api/admin/bookings?${query}&format=csv`} download><Download size={15} />Export CSV</a>}
        {allowed('bookings.edit') && <a className="adm-btn-dark" href="/admin/bookings/new"><Plus size={15} />New booking</a>}
      </>} />

      <div className="adm-card mb-4 flex flex-wrap items-center gap-2 p-3">
        <div className="mr-1 flex rounded border border-[#ddd5c4] p-0.5" role="tablist" aria-label="View">
          <button type="button" role="tab" aria-selected={!calendar} className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-semibold ${!calendar ? 'bg-ink text-ivory' : 'text-stone'}`} onClick={() => set('view', '')}><List size={14} />Table</button>
          <button type="button" role="tab" aria-selected={calendar} className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-semibold ${calendar ? 'bg-ink text-ivory' : 'text-stone'}`} onClick={() => set('view', 'calendar')}><CalendarDays size={14} />Calendar</button>
        </div>
        <form className="relative min-w-[200px] flex-1" onSubmit={(e) => { e.preventDefault(); set('q', q.trim()); }}>
          <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone" />
          <input className="adm-input pl-9" type="search" placeholder="Customer, phone, reference, venue" value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => q.trim() !== f.q && set('q', q.trim())} aria-label="Search bookings" />
        </form>
        <select className="adm-input w-auto" value={f.status} onChange={(e) => set('status', e.target.value)} aria-label="Status">
          <option value="">All statuses</option><option value="active">Confirmed and tentative</option>{statuses.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className="adm-input w-auto" value={f.payment} onChange={(e) => set('payment', e.target.value)} aria-label="Payment">
          <option value="">Any payment</option><option value="due">Balance due</option>{paymentStatuses.map((s) => <option key={s}>{s}</option>)}
        </select>
        {!calendar && <>
          <label className="flex items-center gap-1.5 text-sm text-stone">From <input className="adm-input w-auto" type="date" value={f.from} onChange={(e) => set('from', e.target.value)} /></label>
          <label className="flex items-center gap-1.5 text-sm text-stone">To <input className="adm-input w-auto" type="date" value={f.to} onChange={(e) => set('to', e.target.value)} /></label>
          <select className="adm-input w-auto" value={f.sort} onChange={(e) => set('sort', e.target.value)} aria-label="Sort">
            <option value="">Event date (soonest)</option><option value="past">Event date (latest)</option><option value="newest">Recently created</option>
          </select>
        </>}
      </div>

      {error ? <p className="adm-card p-6 text-red-800" role="alert">{error}</p> : calendar ? (
        <MonthCalendar month={f.month} items={data?.items} onShift={shiftMonth} />
      ) : (
        <>
          {showingUpcoming && <p className="mb-2 text-xs text-stone">Showing events from today onwards. Set a date range or sort by latest to see past events.</p>}
          <div className="adm-card overflow-hidden">
            {!data ? <Spinner /> : data.items.length === 0 ? (
              <Empty title="No bookings here">Convert a lead into a booking from its page, or add one with New booking.</Empty>
            ) : (
              <>
              <ul className="divide-y divide-[#f0ebe1] md:hidden">
                {data.items.map((b: Any) => (
                  <li key={b.id} className="relative px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <a href={`/admin/bookings/${b.id}`} className="font-semibold text-ink after:absolute after:inset-0">{b.customerName}</a>
                      <Badge value={b.status} />
                    </div>
                    <div className="mt-0.5 text-xs text-stone">{b.reference}</div>
                    <div className="mt-1.5 text-sm"><strong>{formatShortDate(b.eventDate)}</strong>{b.eventTime ? ` · ${b.eventTime}` : ''} · {b.eventType ?? 'Event'} · {b.guests} guests</div>
                    {b.venue && <div className="text-sm text-stone">{b.venue}</div>}
                    {allowed('money.view') && <div className="mt-1 flex items-center gap-2 text-sm"><span className="tnum">{formatPKR(b.total)}</span>
                      {(b.balance ?? 0) > 0 ? <span className="font-semibold text-red-800 tnum">{formatPKR(b.balance)} due</span> : <span className="text-emerald-800">Paid</span>}</div>}
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block"><table className="adm-table min-w-[900px]">
                <thead><tr><th>Event date</th><th>Customer</th><th>Event</th><th>Menu</th>{allowed('money.view') && <><th>Total</th><th>Balance</th></>}<th>Status</th></tr></thead>
                <tbody>{data.items.map((b: Any) => (
                  <tr key={b.id}>
                    <td className="whitespace-nowrap"><strong>{formatShortDate(b.eventDate)}</strong><div className="text-xs text-stone">{b.eventTime ?? ''}</div></td>
                    <td><a className="font-semibold text-ink hover:text-gold-deep" href={`/admin/bookings/${b.id}`}>{b.customerName}</a><div className="text-xs text-stone">{b.reference} · {displayPkPhone(b.phone)}</div></td>
                    <td>{b.eventType ?? '—'}<div className="text-xs text-stone">{b.guests} guests{b.venue ? ` · ${b.venue}` : ''}</div></td>
                    <td>{b.menu?.packageName ?? 'Custom menu'}</td>
                    {allowed('money.view') && <><td className="whitespace-nowrap tnum">{formatPKR(b.total)}</td>
                    <td className={`whitespace-nowrap tnum ${(b.balance ?? 0) > 0 ? 'font-semibold text-red-800' : 'text-emerald-800'}`}>{formatPKR(b.balance)}<div><Badge value={b.paymentStatus} /></div></td></>}
                    <td><Badge value={b.status} /></td>
                  </tr>
                ))}</tbody>
              </table></div>
              </>
            )}
          </div>
          {data && <Pager page={page} size={data.size} total={data.total} onPage={setPage} />}
        </>
      )}
    </div>
  );
}

function MonthCalendar({ month, items, onShift }: { month: string; items?: Any[]; onShift: (n: number) => void }) {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const today = inputDate(new Date());
  const byDay = new Map<string, Any[]>();
  for (const b of items ?? []) { const k = inputDate(b.eventDate); byDay.set(k, [...(byDay.get(k) ?? []), b]); }
  const cells: (string | null)[] = [...Array(lead).fill(null)];
  for (let d = 1; d <= days; d++) cells.push(`${month}-${String(d).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  return (
    <div className="adm-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#ece6da] px-4 py-3">
        <button type="button" className="adm-btn-ghost size-9 px-0" onClick={() => onShift(-1)} aria-label="Previous month"><ChevronLeft size={18} /></button>
        <h2 className="font-display text-xl font-semibold">{first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h2>
        <button type="button" className="adm-btn-ghost size-9 px-0" onClick={() => onShift(1)} aria-label="Next month"><ChevronRight size={18} /></button>
      </div>
      {!items ? <Spinner /> : (
        <div className="overflow-x-auto"><div className="grid min-w-[760px] grid-cols-7">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="border-b border-[#ece6da] bg-[#faf8f3] px-2 py-2 text-xs font-semibold text-stone">{d}</div>)}
          {cells.map((c, i) => (
            <div key={i} className={`min-h-28 border-r border-b border-[#f0ebe1] p-1.5 ${!c ? 'bg-[#fbfaf7]' : ''}`}>
              {c && <>
                <span className={`inline-flex size-6 items-center justify-center rounded-full text-xs tnum ${c === today ? 'bg-gold font-bold text-ink' : 'text-stone'}`}>{Number(c.slice(8))}</span>
                <div className="mt-1 space-y-1">{(byDay.get(c) ?? []).map((b) => (
                  <a key={b.id} href={`/admin/bookings/${b.id}`} className={`block truncate rounded px-1.5 py-1 text-[0.72rem] leading-tight ${b.status === 'Tentative' ? 'border border-dashed border-amber-500 bg-amber-50' : b.status === 'Cancelled' ? 'bg-stone-100 text-stone line-through' : 'bg-ink text-ivory'}`}
                    title={`${b.customerName} · ${b.guests} guests${b.venue ? ` · ${b.venue}` : ''}`}>
                    {b.eventTime ? `${b.eventTime} ` : ''}{b.customerName} · {b.guests}
                  </a>
                ))}</div>
              </>}
            </div>
          ))}
        </div></div>
      )}
    </div>
  );
}
