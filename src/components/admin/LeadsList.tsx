import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Download, Plus, Search, MessageCircle, Phone } from 'lucide-react';
import { api, errText, toast, formatShortDate, formatPKR, displayPkPhone, daysFromToday, waLink, allowed } from './lib';
import { Badge, Empty, Field, Modal, PageHead, Pager, Spinner } from './ui';

interface Lead {
  id: string; reference: string; name: string; phone: string; email?: string; eventType: string; eventDate?: string; guests: number;
  packageSnapshot?: { name?: string }; isCustomMenu?: boolean; formType?: 'quote' | 'contact' | 'quick'; completed?: boolean; stage?: string; estimatedAmount?: number; status: string; source: string;
  followUpAt?: string; assignedTo?: { id: string; name: string } | null; createdAt: string; booking?: string; whatsappContinued?: boolean;
}
interface Props {
  statuses: string[]; sources: string[]; eventTypes: string[]; packages: { slug: string; name: string }[];
  customMenuOnly?: boolean; title?: string; sub?: string;
}
const FILTER_KEYS = ['q', 'status', 'source', 'eventType', 'package', 'followUp', 'assigned', 'from', 'to', 'eventFrom', 'eventTo', 'archived', 'sort', 'form', 'unfinished'] as const;

export default function LeadsList({ statuses, sources, eventTypes, packages, customMenuOnly = false, title = 'Requests', sub }: Props) {
  const initial = useMemo(() => {
    const p = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
    return Object.fromEntries(FILTER_KEYS.map((k) => [k, p.get(k) ?? ''])) as Record<(typeof FILTER_KEYS)[number], string>;
  }, []);
  const [filters, setFilters] = useState(initial);
  const [q, setQ] = useState(initial.q);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: Lead[]; total: number; size: number; staff: { id: string; name: string }[] } | null>(null);
  const [error, setError] = useState('');
  const [showNew, setShowNew] = useState(() => typeof location !== 'undefined' && new URLSearchParams(location.search).get('new') === '1');
  const [moreFilters, setMoreFilters] = useState(() => !!(initial.from || initial.to || initial.eventFrom || initial.eventTo || initial.assigned || initial.package));

  const query = useMemo(() => {
    const p = new URLSearchParams();
    for (const k of FILTER_KEYS) if (filters[k]) p.set(k, filters[k]);
    if (customMenuOnly) p.set('customMenu', '1');
    return p;
  }, [filters, customMenuOnly]);

  useEffect(() => {
    const p = new URLSearchParams(query); p.delete('customMenu');
    history.replaceState(null, '', `${location.pathname}${p.size ? `?${p}` : ''}`);
    let live = true;
    setError('');
    api(`/api/admin/leads?${query}&page=${page}`).then((d) => live && setData(d)).catch((e) => live && setError(errText(e)));
    return () => { live = false; };
  }, [query, page]);

  const set = (k: (typeof FILTER_KEYS)[number], v: string) => { setPage(1); setFilters((f) => ({ ...f, [k]: v })); };
  const anyFilter = FILTER_KEYS.some((k) => k !== 'sort' && filters[k]);

  return (
    <div>
      <PageHead title={title} sub={sub ?? 'Every quote and contact request from the website, WhatsApp and phone. Open one to reply, quote or book.'} actions={<>
        {allowed('leads.export') && <a className="adm-btn" href={`/api/admin/leads?${query}&format=csv`} download><Download size={15} />Export CSV</a>}
        <button type="button" className="adm-btn-dark" onClick={() => setShowNew(true)}><Plus size={15} />Add a request</button>
      </>} />

      <div className="adm-card mb-4 p-3">
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); set('q', q.trim()); }}>
          <div className="relative min-w-[220px] flex-1">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone" />
            <input className="adm-input pl-9" type="search" placeholder="Name, phone, email, reference, venue" value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => q.trim() !== filters.q && set('q', q.trim())} aria-label="Search leads" />
          </div>
          <select className="adm-input w-auto" value={filters.status} onChange={(e) => set('status', e.target.value)} aria-label="Status">
            <option value="">All statuses</option><option value="open">Open (not closed)</option>
            {statuses.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select className="adm-input w-auto" value={filters.followUp} onChange={(e) => set('followUp', e.target.value)} aria-label="Follow-up">
            <option value="">Any follow-up</option><option value="pending">Follow-up pending</option><option value="overdue">Follow-up overdue</option>
          </select>
          <select className="adm-input w-auto" value={filters.source} onChange={(e) => set('source', e.target.value)} aria-label="Source">
            <option value="">All sources</option>{sources.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select className="adm-input w-auto" value={filters.unfinished ? 'unfinished' : filters.form} onChange={(e) => { const v = e.target.value; setPage(1); setFilters((f) => ({ ...f, form: v === 'unfinished' ? '' : v, unfinished: v === 'unfinished' ? '1' : '' })); }} aria-label="Form">
            <option value="">All forms</option><option value="quote">Full quote form</option><option value="quick">Home page quick quote</option><option value="contact">Contact form</option><option value="unfinished">Unfinished quick quotes</option>
          </select>
          <select className="adm-input w-auto" value={filters.eventType} onChange={(e) => set('eventType', e.target.value)} aria-label="Event type">
            <option value="">All events</option>{eventTypes.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select className="adm-input w-auto" value={filters.sort} onChange={(e) => set('sort', e.target.value)} aria-label="Sort">
            <option value="">Newest first</option><option value="oldest">Oldest first</option><option value="event">By event date</option><option value="followup">By follow-up date</option><option value="guests">Most guests</option>
          </select>
          <button type="button" className="adm-btn-ghost" onClick={() => setMoreFilters((v) => !v)} aria-expanded={moreFilters}>{moreFilters ? 'Fewer filters' : 'More filters'}</button>
          {anyFilter && <button type="button" className="adm-btn-ghost" onClick={() => { setQ(''); setPage(1); setFilters(Object.fromEntries(FILTER_KEYS.map((k) => [k, ''])) as typeof filters); }}>Clear</button>}
        </form>
        {moreFilters && (
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#f0ebe1] pt-3 md:grid-cols-4 xl:grid-cols-7">
            <Field label="Received from"><input className="adm-input" type="date" value={filters.from} onChange={(e) => set('from', e.target.value)} /></Field>
            <Field label="Received to"><input className="adm-input" type="date" value={filters.to} onChange={(e) => set('to', e.target.value)} /></Field>
            <Field label="Event from"><input className="adm-input" type="date" value={filters.eventFrom} onChange={(e) => set('eventFrom', e.target.value)} /></Field>
            <Field label="Event to"><input className="adm-input" type="date" value={filters.eventTo} onChange={(e) => set('eventTo', e.target.value)} /></Field>
            {!customMenuOnly && <Field label="Menu"><select className="adm-input" value={filters.package} onChange={(e) => set('package', e.target.value)}>
              <option value="">Any</option><option value="custom">Custom menu</option><option value="none">No package chosen</option>
              {packages.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
            </select></Field>}
            <Field label="Assigned to"><select className="adm-input" value={filters.assigned} onChange={(e) => set('assigned', e.target.value)}>
              <option value="">Anyone</option><option value="me">Me</option><option value="none">Nobody</option>
              {data?.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select></Field>
            <Field label="Archive"><select className="adm-input" value={filters.archived} onChange={(e) => set('archived', e.target.value)}>
              <option value="">Active leads</option><option value="1">Archived leads</option>
            </select></Field>
          </div>
        )}
      </div>

      <div className="adm-card overflow-hidden">
        {error ? <p className="p-6 text-sm text-red-800" role="alert">{error}</p> : !data ? <Spinner /> : data.items.length === 0 ? (
          <Empty title={anyFilter ? 'No leads match these filters' : customMenuOnly ? 'No custom menu inquiries yet' : 'No leads yet'}>
            {anyFilter ? 'Try clearing a filter or searching for something else.' : 'Inquiries from the website quote form appear here as soon as they are sent.'}
          </Empty>
        ) : (
          <>
          <ul className="divide-y divide-[#f0ebe1] md:hidden">
            {data.items.map((l) => {
              const due = l.followUpAt ? daysFromToday(l.followUpAt) : null;
              return (
                <li key={l.id} className="relative px-4 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <span><a href={`/admin/leads/${l.id}`} className="font-semibold text-ink after:absolute after:inset-0">{l.name}</a> <FormTag t={l.formType} done={l.completed} /></span>
                    <Badge value={l.status} />
                  </div>
                  <div className="mt-0.5 text-xs text-stone">{l.reference} · {formatShortDate(l.createdAt)} · {l.source}</div>
                  <div className="mt-1.5 text-sm">{l.eventType} · {l.guests ? `${l.guests} guests` : 'Guests not given'}{l.eventDate ? ` · ${formatShortDate(l.eventDate)}` : ''}</div>
                  <div className="text-sm text-stone">{l.isCustomMenu ? 'Custom menu' : l.packageSnapshot?.name ?? (l.formType === 'contact' ? 'Contact form' : 'No package chosen')}{l.estimatedAmount ? ` · ${formatPKR(l.estimatedAmount)}` : ''}</div>
                  {l.followUpAt && <div className={`mt-1 text-xs ${due! < 0 ? 'font-semibold text-red-800' : due === 0 ? 'font-semibold text-amber-800' : 'text-stone'}`}>
                    Follow-up {due! < 0 ? `overdue since ${formatShortDate(l.followUpAt)}` : due === 0 ? 'today' : formatShortDate(l.followUpAt)}</div>}
                </li>
              );
            })}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="adm-table min-w-[960px]">
              <thead><tr><th>Received</th><th>Customer</th><th>Event</th><th>Menu</th><th>Estimate</th><th>Status</th><th>Follow-up</th><th>Assigned</th><th><span className="sr-only">Contact</span></th></tr></thead>
              <tbody>
                {data.items.map((l) => {
                  const due = l.followUpAt ? daysFromToday(l.followUpAt) : null;
                  return (
                    <tr key={l.id}>
                      <td className="whitespace-nowrap text-stone">{formatShortDate(l.createdAt)}<div className="text-xs">{l.source}</div></td>
                      <td><a href={`/admin/leads/${l.id}`} className="font-semibold text-ink hover:text-gold-deep">{l.name}</a> <FormTag t={l.formType} done={l.completed} />
                        <div className="text-xs text-stone">{l.reference} · {displayPkPhone(l.phone)}</div></td>
                      <td>{l.eventType}<div className="text-xs text-stone">{l.guests ? `${l.guests} guests` : 'Guests not given'}{l.eventDate ? ` · ${formatShortDate(l.eventDate)}` : ''}</div></td>
                      <td>{l.isCustomMenu ? 'Custom menu' : l.packageSnapshot?.name ?? <span className="text-stone">{l.formType === 'contact' ? 'Contact form' : 'Not chosen'}</span>}</td>
                      <td className="whitespace-nowrap tnum">{l.estimatedAmount ? formatPKR(l.estimatedAmount) : '—'}</td>
                      <td><Badge value={l.status} />{l.booking && <div className="mt-1 text-xs text-emerald-800">Booked</div>}</td>
                      <td className={`whitespace-nowrap text-xs ${due !== null && due < 0 ? 'font-semibold text-red-800' : due === 0 ? 'font-semibold text-amber-800' : 'text-stone'}`}>
                        {l.followUpAt ? (due! < 0 ? `Overdue · ${formatShortDate(l.followUpAt)}` : due === 0 ? 'Today' : formatShortDate(l.followUpAt)) : '—'}
                      </td>
                      <td className="text-xs">{l.assignedTo?.name ?? <span className="text-stone">—</span>}</td>
                      <td className="whitespace-nowrap">
                        <a className="adm-btn-ghost size-8 px-0" href={waLink(l.phone, `Assalam-o-Alaikum ${l.name}, this is Zauq-e-Taqreeb about your inquiry ${l.reference}.`)} target="_blank" rel="noopener" aria-label={`WhatsApp ${l.name}`}
                          onClick={() => void api(`/api/admin/leads/${l.id}/contact`, { body: { channel: 'whatsapp' } }).catch(() => null)}><MessageCircle size={16} /></a>
                        <a className="adm-btn-ghost size-8 px-0" href={`tel:+${l.phone}`} aria-label={`Call ${l.name}`}
                          onClick={() => void api(`/api/admin/leads/${l.id}/contact`, { body: { channel: 'call' } }).catch(() => null)}><Phone size={16} /></a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
      {data && <Pager page={page} size={data.size} total={data.total} onPage={setPage} />}

      <NewLead open={showNew} onClose={() => setShowNew(false)} sources={sources} eventTypes={eventTypes} packages={packages} />
    </div>
  );
}

function NewLead({ open, onClose, sources, eventTypes, packages }: { open: boolean; onClose: () => void; sources: string[]; eventTypes: string[]; packages: { slug: string; name: string }[] }) {
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true); setErrors({});
    try {
      const r = await api<{ id: string; reference: string }>('/api/admin/leads', { body });
      toast(`Lead ${r.reference} added.`);
      location.href = `/admin/leads/${r.id}`;
    } catch (err) {
      setErrors((err as { fieldErrors?: Record<string, string> }).fieldErrors ?? {});
      toast(errText(err), 'error');
    } finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Add a request">
      <p className="mb-4 text-sm text-stone">For inquiries that came in by phone, WhatsApp or in person.</p>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" noValidate>
        <Field label="Full name *" error={errors.name}><input className="adm-input" name="name" required /></Field>
        <Field label="WhatsApp number *" error={errors.phone}><input className="adm-input" name="phone" inputMode="tel" placeholder="0300 1234567" required /></Field>
        <Field label="Event type *" error={errors.eventType}><select className="adm-input" name="eventType" required defaultValue="">
          <option value="" disabled>Choose…</option>{eventTypes.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Guests *" error={errors.guests}><input className="adm-input" name="guests" type="number" min={1} required /></Field>
        <Field label="Event date" error={errors.eventDate}><input className="adm-input" name="eventDate" type="date" /></Field>
        <Field label="Package" error={errors.packageSlug}><select className="adm-input" name="packageSlug" defaultValue="">
          <option value="">Not chosen yet</option>{packages.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}</select></Field>
        <Field label="Email" error={errors.email}><input className="adm-input" name="email" type="email" /></Field>
        <Field label="Came in by" error={errors.source}><select className="adm-input" name="source" defaultValue="Phone">{sources.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Venue" error={errors.venue}><input className="adm-input" name="venue" /></Field>
        <Field label="Area" error={errors.area}><input className="adm-input" name="area" /></Field>
        <Field label="Notes from the customer" error={errors.message} className="sm:col-span-2"><textarea className="adm-input" name="message" rows={3} /></Field>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="adm-btn" onClick={onClose}>Cancel</button>
          <button className="adm-btn-dark" disabled={busy}>{busy ? 'Saving…' : 'Save lead'}</button>
        </div>
      </form>
    </Modal>
  );
}

function FormTag({ t, done }: { t?: 'quote' | 'contact' | 'quick'; done?: boolean }) {
  const label = t === 'contact' ? 'Contact' : t === 'quick' ? 'Quick quote' : 'Quote';
  return (
    <>
      <span className={`adm-badge ml-1 align-middle ${t === 'contact' ? 'bg-stone-100 text-stone-700' : 'bg-[#f6ecd6] text-[#7a5a17]'}`}>{label}</span>
      {done === false && <span className="adm-badge ml-1 bg-red-50 align-middle text-red-700" title="Left after giving contact details. Call them.">Unfinished</span>}
    </>
  );
}
