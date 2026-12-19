import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Download, MessageCircle, Phone, Search, Trash2 } from 'lucide-react';
import { api, errText, toast, formatPKR, formatShortDate, displayPkPhone, waLink, allowed } from './lib';
import { Badge, Empty, Field, PageHead, Pager, Spinner } from './ui';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export function CustomersList() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Any>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true; setError('');
    api(`/api/admin/customers?q=${encodeURIComponent(query)}&page=${page}`).then((d) => live && setData(d)).catch((e) => live && setError(errText(e)));
    return () => { live = false; };
  }, [query, page]);
  return (
    <div>
      <PageHead title="Customers" sub="Everyone who has sent an inquiry or booked, matched by WhatsApp number."
        actions={allowed('leads.export') ? <a className="adm-btn" href={`/api/admin/customers?q=${encodeURIComponent(query)}&format=csv`} download><Download size={15} />Export CSV</a> : undefined} />
      <form className="adm-card relative mb-4 p-3" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(q.trim()); }}>
        <Search size={15} className="pointer-events-none absolute top-1/2 left-6 -translate-y-1/2 text-stone" />
        <input className="adm-input pl-9" type="search" placeholder="Name, phone, email or area" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search customers" />
      </form>
      <div className="adm-card overflow-hidden">
        {error ? <p className="p-6 text-red-800">{error}</p> : !data ? <Spinner /> : data.items.length === 0 ? (
          <Empty title={query ? 'No customers match' : 'No customers yet'}>{query ? 'Try another name or number.' : 'Customers are added automatically with their first inquiry or booking.'}</Empty>
        ) : (
          <>
          <ul className="divide-y divide-[#f0ebe1] md:hidden">
            {data.items.map((c: Any) => (
              <li key={c.id} className="relative px-4 py-3.5">
                <a className="font-semibold text-ink after:absolute after:inset-0" href={`/admin/customers/${c.id}`}>{c.name}</a>
                <div className="mt-0.5 text-sm">{displayPkPhone(c.phone)}{c.area ? ` · ${c.area}` : ''}</div>
                <div className="mt-1 text-xs text-stone">{c.leadCount ?? 0} inquiries · {c.bookings} bookings{c.value ? ` · ${formatPKR(c.value)} booked` : ''}</div>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block"><table className="adm-table min-w-[800px]">
            <thead><tr><th>Customer</th><th>Contact</th><th>Inquiries</th><th>Bookings</th>{allowed('money.view') && <><th>Booked value</th><th>Paid</th></>}<th>Last inquiry</th></tr></thead>
            <tbody>{data.items.map((c: Any) => (
              <tr key={c.id}>
                <td><a className="font-semibold text-ink hover:text-gold-deep" href={`/admin/customers/${c.id}`}>{c.name}</a>{c.area && <div className="text-xs text-stone">{c.area}</div>}</td>
                <td>{displayPkPhone(c.phone)}{c.email && <div className="text-xs text-stone">{c.email}</div>}</td>
                <td className="tnum">{c.leadCount ?? 0}</td><td className="tnum">{c.bookings}</td>
                {allowed('money.view') && <><td className="tnum">{c.value ? formatPKR(c.value) : '—'}</td><td className="tnum">{c.paid ? formatPKR(c.paid) : '—'}</td></>}
                <td className="whitespace-nowrap text-stone">{formatShortDate(c.lastLeadAt ?? c.createdAt)}</td>
              </tr>
            ))}</tbody>
          </table></div>
          </>
        )}
      </div>
      {data && <Pager page={page} size={data.size} total={data.total} onPage={setPage} />}
    </div>
  );
}

export function CustomerDetail({ id }: { id: string }) {
  const [d, setD] = useState<Any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const load = useCallback(() => api(`/api/admin/customers/${id}`).then(setD).catch((e) => setError(errText(e))), [id]);
  useEffect(() => { void load(); }, [load]);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true); setErrors({});
    try { await api(`/api/admin/customers/${id}`, { method: 'PATCH', body }); toast('Customer saved.'); await load(); }
    catch (err) { setErrors((err as { fieldErrors?: Record<string, string> }).fieldErrors ?? {}); toast(errText(err), 'error'); } finally { setBusy(false); }
  }
  async function remove() {
    if (!confirm(`Delete ${d.customer.name}? This cannot be undone.`)) return;
    setBusy(true);
    try { await api(`/api/admin/customers/${id}`, { method: 'DELETE' }); toast('Customer deleted.'); window.location.href = '/admin/customers'; }
    catch (err) { toast(errText(err), 'error'); setBusy(false); }
  }
  if (error) return <p className="adm-card p-6 text-red-800">{error}</p>;
  if (!d) return <Spinner />;
  const c = d.customer;
  return (
    <div>
      <a href="/admin/customers" className="mb-3 inline-flex items-center gap-1.5 text-sm text-stone hover:text-ink"><ArrowLeft size={15} />All customers</a>
      <PageHead title={c.name} sub={`${displayPkPhone(c.phone)}${c.email ? ` · ${c.email}` : ''}`} actions={<>
        <a className="adm-btn" href={waLink(c.phone)} target="_blank" rel="noopener"><MessageCircle size={15} />WhatsApp</a>
        <a className="adm-btn" href={`tel:+${c.phone}`}><Phone size={15} />Call</a>
        {allowed('customers.edit') && d.bookings.length === 0 && (
          <button type="button" className="adm-btn" onClick={remove} disabled={busy}><Trash2 size={15} />Delete</button>
        )}
      </>} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <section className="adm-card overflow-hidden">
            <h2 className="adm-h2 px-5 pt-5 pb-3">Bookings</h2>
            {d.bookings.length === 0 ? <p className="px-5 pb-5 text-sm text-stone">No bookings.</p> : (
              <div className="overflow-x-auto"><table className="adm-table"><thead><tr><th>Event date</th><th>Booking</th><th>Guests</th>{allowed('money.view') && <><th>Total</th><th>Balance</th></>}<th>Status</th></tr></thead>
                <tbody>{d.bookings.map((b: Any) => (
                  <tr key={b._id}><td>{formatShortDate(b.eventDate)}</td><td><a className="font-semibold hover:text-gold-deep" href={`/admin/bookings/${b._id}`}>{b.reference}</a><div className="text-xs text-stone">{b.eventType}</div></td>
                    <td className="tnum">{b.guests}</td>{allowed('money.view') && <><td className="tnum">{formatPKR(b.total)}</td><td className="tnum">{formatPKR(b.balance)}</td></>}<td><Badge value={b.status} /> <Badge value={b.paymentStatus} /></td></tr>
                ))}</tbody></table></div>
            )}
          </section>
          <section className="adm-card overflow-hidden">
            <h2 className="adm-h2 px-5 pt-5 pb-3">Inquiries</h2>
            {d.leads.length === 0 ? <p className="px-5 pb-5 text-sm text-stone">No inquiries.</p> : (
              <div className="overflow-x-auto"><table className="adm-table"><thead><tr><th>Received</th><th>Inquiry</th><th>Event date</th><th>Guests</th><th>Status</th></tr></thead>
                <tbody>{d.leads.map((l: Any) => (
                  <tr key={l._id}><td>{formatShortDate(l.createdAt)}</td><td><a className="font-semibold hover:text-gold-deep" href={`/admin/leads/${l._id}`}>{l.reference}</a><div className="text-xs text-stone">{l.eventType}</div></td>
                    <td>{formatShortDate(l.eventDate)}</td><td className="tnum">{l.guests}</td><td><Badge value={l.status} /></td></tr>
                ))}</tbody></table></div>
            )}
          </section>
        </div>
        <form onSubmit={save} className="adm-card adm-card-pad space-y-3 self-start" noValidate>
          <h2 className="adm-h2">Details</h2>
          <Field label="Name" error={errors.name}><input className="adm-input" name="name" defaultValue={c.name} /></Field>
          <Field label="Email" error={errors.email}><input className="adm-input" name="email" type="email" defaultValue={c.email ?? ''} /></Field>
          <Field label="Area" error={errors.area}><input className="adm-input" name="area" defaultValue={c.area ?? ''} /></Field>
          <Field label="Notes" error={errors.notes}><textarea className="adm-input" name="notes" rows={4} defaultValue={c.notes ?? ''} /></Field>
          {allowed('customers.edit') ? <button className="adm-btn-dark w-full" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button> : <p className="text-xs text-stone">Your role can see customers but not change them.</p>}
        </form>
      </div>
    </div>
  );
}
