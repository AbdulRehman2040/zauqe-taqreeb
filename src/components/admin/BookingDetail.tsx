import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, FileDown, Mail, MessageCircle, Pencil, Phone, Plus, Printer, Trash2 } from 'lucide-react';
import { api, errText, toast, formatDate, formatShortDate, formatPKR, displayPkPhone, inputDate, waLink, allowed } from './lib';
import { Badge, Field, Modal, Spinner } from './ui';
import BookingForm, { type PackageOption } from './BookingForm';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Props { id: string; statuses: string[]; eventTypes: string[]; methods: string[]; created?: boolean }

export default function BookingDetail({ id, statuses, eventTypes, methods }: Props) {
  const money = allowed('money.view');
  const canEdit = allowed('bookings.edit');
  const [d, setD] = useState<Any>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState('');
  const load = useCallback(() => api(`/api/admin/bookings/${id}`).then(setD).catch((e) => setError(errText(e))), [id]);
  useEffect(() => { void load(); }, [load]);

  async function email(kind: string, label: string) {
    if (!confirm(`Email the ${label} to ${d.booking.email}?`)) return;
    setBusy(kind);
    try {
      const r = await api<{ sent: boolean; error?: string }>(`/api/admin/bookings/${id}/email`, { body: { kind } });
      toast(r.sent ? `${label[0].toUpperCase()}${label.slice(1)} emailed.` : `Not sent yet; it will be retried automatically (${r.error ?? 'error'}).`, r.sent ? 'ok' : 'error');
      await load();
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function setStatus(status: string) {
    try { await api(`/api/admin/bookings/${id}`, { method: 'PATCH', body: { status } }); toast(`Marked ${status}.`); await load(); }
    catch (e) { toast(errText(e), 'error'); }
  }
  async function removePayment(p: Any) {
    if (!confirm(`Delete payment ${p.reference} of ${formatPKR(p.amount)}? The balance will be recalculated.`)) return;
    try { await api(`/api/admin/payments/${p._id}`, { method: 'DELETE' }); toast('Payment deleted.'); await load(); }
    catch (e) { toast(errText(e), 'error'); }
  }
  async function receipt(p: Any) {
    try {
      const r = await api<{ sent: boolean; error?: string }>(`/api/admin/payments/${p._id}/receipt`, { body: {} });
      toast(r.sent ? 'Receipt emailed.' : `Receipt queued for retry (${r.error ?? ''}).`, r.sent ? 'ok' : 'error'); await load();
    } catch (e) { toast(errText(e), 'error'); }
  }

  if (error) return <p className="adm-card p-6 text-red-800" role="alert">{error}</p>;
  if (!d) return <Spinner />;
  const b = d.booking;
  const extras = (b.additionalCharges ?? []).reduce((t: number, c: Any) => t + (c.amount ?? 0), 0);
  const pdf = (kind: string) => `/api/admin/bookings/${id}/pdf?kind=${kind}`;

  return (
    <div>
      <a href="/admin/bookings" className="adm-noprint mb-3 inline-flex items-center gap-1.5 text-sm text-stone hover:text-ink"><ArrowLeft size={15} />All bookings</a>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3"><h1 className="adm-h1">{b.customerName}</h1><Badge value={b.status} /><Badge value={b.paymentStatus} /></div>
          <p className="mt-1 text-sm text-stone">{b.reference} · {b.eventType ?? 'Event'} on {formatDate(b.eventDate)}{b.eventTime ? ` at ${b.eventTime}` : ''}{d.lead ? <> · from inquiry <a className="underline" href={`/admin/leads/${b.lead}`}>{d.lead.reference}</a></> : null}</p>
        </div>
        <div className="adm-noprint flex flex-wrap gap-2">
          <a className="adm-btn" href={waLink(b.phone)} target="_blank" rel="noopener"><MessageCircle size={15} />WhatsApp</a>
          <a className="adm-btn" href={`tel:+${b.phone}`}><Phone size={15} />Call</a>
          <button type="button" className="adm-btn" onClick={() => print()}><Printer size={15} />Print</button>
          {canEdit && <button type="button" className="adm-btn-dark" onClick={() => setEditing(true)}><Pencil size={15} />Edit booking</button>}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <section className="adm-card adm-card-pad">
            <h2 className="adm-h2 mb-3">Event</h2>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <Item k="Phone" v={displayPkPhone(b.phone)} /><Item k="Email" v={b.email} /><Item k="Guests" v={b.guests} />
              <Item k="Date" v={`${formatDate(b.eventDate)}${b.eventTime ? ` at ${b.eventTime}` : ''}`} /><Item k="Venue" v={b.venue} /><Item k="Address" v={b.address} />
            </dl>
            {b.notes && <p className="mt-4 rounded bg-[#faf8f3] p-3 text-sm whitespace-pre-line"><span className="adm-label">Internal notes</span>{b.notes}</p>}
          </section>
          <section className="adm-card adm-card-pad">
            <h2 className="adm-h2 mb-1">Menu: {b.menu?.packageName || 'Custom menu'}</h2>
            <p className="mb-3 text-xs text-stone">Saved with the booking. Changing a package later does not change this menu or price.</p>
            {b.menu?.items?.length ? <ul className="columns-1 gap-6 text-sm sm:columns-2">{b.menu.items.map((x: string, i: number) => <li key={i} className="py-0.5">• {x}</li>)}</ul> : <p className="text-sm text-stone">No dishes listed yet.</p>}
          </section>
          {money && <section className="adm-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5 pb-3">
              <h2 className="adm-h2">Payments</h2>
              {allowed('payments.record') && <button type="button" className="adm-btn-dark adm-noprint" onClick={() => setPaying(true)}><Plus size={15} />Record payment</button>}
            </div>
            {d.payments.length === 0 ? <p className="px-5 pb-5 text-sm text-stone">No payments recorded yet.</p> : (
              <div className="overflow-x-auto"><table className="adm-table">
                <thead><tr><th>Date</th><th>Reference</th><th>Type</th><th>Method</th><th className="text-right">Amount</th><th className="adm-noprint"><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>{d.payments.map((p: Any) => (
                  <tr key={p._id}>
                    <td className="whitespace-nowrap">{formatShortDate(p.receivedAt)}</td>
                    <td>{p.reference}{p.note && <div className="text-xs text-stone">{p.note}</div>}</td>
                    <td>{p.kind}</td><td>{p.method}</td>
                    <td className={`text-right font-semibold tnum ${p.kind === 'Refund' ? 'text-red-800' : ''}`}>{p.kind === 'Refund' ? '−' : ''}{formatPKR(p.amount)}</td>
                    <td className="adm-noprint whitespace-nowrap text-right">
                      {p.kind !== 'Refund' && <a className="adm-btn-ghost min-h-8 px-2 text-xs" href={`/api/admin/payments/${p._id}/receipt`} target="_blank" rel="noopener">Receipt</a>}
                      {p.kind !== 'Refund' && b.email && allowed('payments.record') && <button type="button" className="adm-btn-ghost min-h-8 px-2 text-xs" onClick={() => void receipt(p)}>Email</button>}
                      {allowed('payments.delete') && <button type="button" className="adm-btn-ghost size-8 px-0" aria-label="Delete payment" onClick={() => void removePayment(p)}><Trash2 size={14} /></button>}
                    </td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </section>}
          {!money && <p className="rounded border border-[#e7e1d4] bg-white p-4 text-sm text-stone">Prices and payments are hidden for your role.</p>}
        </div>

        <aside className="space-y-4">
          {money && <section className="adm-card adm-card-pad">
            <h2 className="adm-h2 mb-3">Amounts (PKR)</h2>
            <dl className="space-y-1.5 text-sm">
              <Row k={`${b.guests} guests × ${formatPKR(b.pricePerHead)}`} v={formatPKR(b.subtotal)} />
              {(b.additionalCharges ?? []).map((c: Any, i: number) => <Row key={i} k={c.label} v={formatPKR(c.amount)} />)}
              {b.discount > 0 && <Row k="Discount" v={`− ${formatPKR(b.discount)}`} />}
              <div className="my-2 border-t border-[#ece6da]" />
              <Row k="Total" v={formatPKR(b.total)} strong />
              <Row k="Received" v={formatPKR(b.amountPaid)} />
              <Row k="Balance" v={formatPKR(b.balance)} strong tone={(b.balance ?? 0) > 0 ? 'text-red-800' : 'text-emerald-800'} />
            </dl>
            {extras > 0 && <p className="mt-2 text-xs text-stone">Includes {formatPKR(extras)} of extras.</p>}
          </section>}
          {money && canEdit && <section className="adm-card adm-card-pad adm-noprint">
            <h2 className="adm-h2 mb-3">Documents</h2>
            <div className="grid gap-2">
              {[['quotation', 'Quotation'], ['confirmation', 'Booking confirmation'], ['invoice', 'Invoice']].map(([k, label]) => (
                <div key={k} className="flex items-center justify-between gap-2 text-sm">
                  <span>{label}</span>
                  <span className="flex gap-1.5">
                    <a className="adm-btn min-h-8 px-2.5 text-xs" href={pdf(k)} target="_blank" rel="noopener"><FileDown size={13} />PDF</a>
                    <button type="button" className="adm-btn min-h-8 px-2.5 text-xs" disabled={!b.email || busy === k} title={b.email ? '' : 'Add an email address first'} onClick={() => void email(k, label.toLowerCase())}><Mail size={13} />{busy === k ? 'Sending…' : 'Email'}</button>
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-2 text-sm">
                <span>Event reminder</span>
                <button type="button" className="adm-btn min-h-8 px-2.5 text-xs" disabled={!b.email || busy === 'reminder'} onClick={() => void email('reminder', 'event reminder')}><Mail size={13} />Email</button>
              </div>
            </div>
            {!b.email && <p className="mt-3 text-xs text-stone">No customer email on file: download the PDFs and share them on WhatsApp, or add an email with Edit booking.</p>}
          </section>}
          {canEdit && <section className="adm-card adm-card-pad adm-noprint">
            <h2 className="adm-h2 mb-3">Status</h2>
            <div className="flex flex-wrap gap-2">
              {statuses.filter((s) => s !== b.status).map((s) => (
                <button key={s} type="button" className={s === 'Cancelled' ? 'adm-btn-danger' : 'adm-btn'} onClick={() => { if (s !== 'Cancelled' || confirm('Cancel this booking? The linked inquiry will be marked Cancelled too.')) void setStatus(s); }}>Mark {s}</button>
              ))}
            </div>
          </section>}
          <section className="adm-card adm-card-pad text-sm adm-noprint">
            <h2 className="adm-h2 mb-2">Emails</h2>
            {d.emails.length === 0 ? <p className="text-stone">None sent yet.</p> : (
              <ul className="space-y-2">{d.emails.map((m: Any) => (
                <li key={m._id}><div className="flex items-center justify-between gap-2"><span className="truncate">{m.subject}</span><Badge value={m.status} /></div>
                  <span className="text-xs text-stone">{formatShortDate(m.sentAt ?? m.createdAt)}{m.status === 'failed' ? ` · ${m.lastError ?? ''}` : ''}</span></li>
              ))}</ul>
            )}
          </section>
        </aside>
      </div>

      <Modal open={editing} onClose={() => setEditing(false)} title={`Edit ${b.reference}`} wide>
        <BookingForm packages={d.packages as PackageOption[]} eventTypes={eventTypes} statuses={statuses} submitLabel="Save changes" onCancel={() => setEditing(false)}
          initial={{
            customerName: b.customerName, phone: displayPkPhone(b.phone), email: b.email ?? '', eventType: b.eventType ?? '', eventDate: inputDate(b.eventDate), eventTime: b.eventTime ?? '',
            venue: b.venue ?? '', address: b.address ?? '', guests: b.guests, packageSlug: b.menu?.packageSlug ?? '', packageName: b.menu?.packageName ?? '', items: b.menu?.items ?? [],
            pricePerHead: b.pricePerHead, additionalCharges: (b.additionalCharges ?? []).map((c: Any) => ({ label: c.label, amount: c.amount })), discount: b.discount ?? 0, status: b.status, notes: b.notes ?? '',
          }}
          onSubmit={async (body) => { await api(`/api/admin/bookings/${id}`, { method: 'PATCH', body }); toast('Booking updated.'); setEditing(false); await load(); }} />
      </Modal>

      <PaymentModal open={paying} onClose={() => setPaying(false)} booking={b} methods={methods} onDone={() => { setPaying(false); void load(); }} />
    </div>
  );
}

function PaymentModal({ open, onClose, booking, methods, onDone }: { open: boolean; onClose: () => void; booking: Any; methods: string[]; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true); setErrors({});
    try {
      const r = await api<{ reference: string; email?: { sent: boolean } }>(`/api/admin/bookings/${booking._id}/payments`, { body: { ...f, amount: Number(f.amount), sendReceipt: f.sendReceipt === 'on' } });
      toast(`Payment ${r.reference} recorded.${r.email ? (r.email.sent ? ' Receipt emailed.' : ' Receipt queued for retry.') : ''}`);
      onDone();
    } catch (err) { setErrors((err as { fieldErrors?: Record<string, string> }).fieldErrors ?? {}); toast(errText(err), 'error'); } finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Record a payment">
      <p className="mb-4 text-sm text-stone">Balance now: <strong>{formatPKR(booking.balance)}</strong></p>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" noValidate>
        <Field label="Amount (PKR)" error={errors.amount}><input className="adm-input" name="amount" type="number" min={1} defaultValue={booking.balance > 0 ? booking.balance : ''} required /></Field>
        <Field label="Type" error={errors.kind}><select className="adm-input" name="kind" defaultValue={booking.amountPaid > 0 ? 'Instalment' : 'Advance'}>
          {['Advance', 'Instalment', 'Final', 'Refund'].map((k) => <option key={k}>{k}</option>)}</select></Field>
        <Field label="Method" error={errors.method}><select className="adm-input" name="method">{methods.map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Received on" error={errors.receivedAt}><input className="adm-input" name="receivedAt" type="date" defaultValue={inputDate(new Date())} /></Field>
        <Field label="Note" error={errors.note} className="sm:col-span-2"><input className="adm-input" name="note" placeholder="For example: bank reference or who paid" /></Field>
        {booking.email && <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="sendReceipt" /> Email a receipt to {booking.email}</label>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <button type="button" className="adm-btn" onClick={onClose}>Cancel</button>
          <button className="adm-btn-dark" disabled={busy}>{busy ? 'Saving…' : 'Save payment'}</button>
        </div>
      </form>
    </Modal>
  );
}

function Item({ k, v }: { k: string; v?: string | number | null }) {
  return <div><dt className="text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-stone">{k}</dt><dd className="mt-0.5 break-words">{v === undefined || v === null || v === '' ? <span className="text-stone">—</span> : v}</dd></div>;
}
function Row({ k, v, strong = false, tone = '' }: { k: string; v: string; strong?: boolean; tone?: string }) {
  return <div className={`flex justify-between gap-3 ${strong ? 'font-semibold text-ink' : ''} ${tone}`}><dt className="text-left">{k}</dt><dd className="tnum whitespace-nowrap">{v}</dd></div>;
}
