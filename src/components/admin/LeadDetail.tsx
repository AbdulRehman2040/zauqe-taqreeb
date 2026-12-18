import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, MessageCircle, Phone, Mail, Archive, CalendarCheck, FileDown, Send, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, errText, toast, formatDate, formatShortDate, formatPKR, displayPkPhone, inputDate, inputDateTime, fromInputDateTime, waLink, daysFromToday, allowed } from './lib';
import { Badge, Field, LinesInput, Modal, Spinner } from './ui';
import BookingForm, { type BookingValues, type PackageOption } from './BookingForm';

interface Props { id: string; statuses: string[]; eventTypes: string[]; contactMethods: string[]; bookingStatuses: string[]; businessName: string }
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export default function LeadDetail({ id, statuses, eventTypes, contactMethods, bookingStatuses, businessName }: Props) {
  const [d, setD] = useState<Any>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [converting, setConverting] = useState(false);
  const load = useCallback(() => api(`/api/admin/leads/${id}`).then(setD).catch((e) => setError(errText(e))), [id]);
  useEffect(() => { void load(); }, [load]);

  async function patch(body: Record<string, unknown>, msg = 'Saved.') {
    try { await api(`/api/admin/leads/${id}`, { method: 'PATCH', body }); toast(msg); await load(); return true; }
    catch (e) { toast(errText(e), 'error'); throw e; }
  }
  const contact = (channel: string) => void api(`/api/admin/leads/${id}/contact`, { body: { channel } }).then(load).catch(() => null);

  if (error) return <p className="adm-card p-6 text-red-800" role="alert">{error}</p>;
  if (!d) return <Spinner />;
  const l = d.lead;
  const waText = `Assalam-o-Alaikum ${l.name}, this is ${businessName} about your catering inquiry ${l.reference}.`;
  const due = l.followUpAt ? daysFromToday(l.followUpAt) : null;

  return (
    <div>
      <a href="/admin/leads" className="mb-3 inline-flex items-center gap-1.5 text-sm text-stone hover:text-ink"><ArrowLeft size={15} />All leads</a>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3"><h1 className="adm-h1">{l.name}</h1><Badge value={l.status} />{l.archived && <Badge value="Archived" />}{l.completed === false && <span className="adm-badge bg-red-50 text-red-700">Unfinished</span>}</div>
          {l.completed === false && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">They left the home page quote {l.stage === 'event' ? 'after giving their event details' : 'after giving their contact details'}, before choosing a menu. Call or WhatsApp them to finish the quote.</p>}
          <p className="mt-1 text-sm text-stone">{l.formType === 'contact' ? 'Contact form' : l.formType === 'quick' ? 'Home page quick quote' : 'Quote request'} · {l.reference} · received {formatDate(l.createdAt, true)} · {l.source}{l.whatsappContinued ? ' · continued on WhatsApp' : ''}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a className="adm-btn" href={waLink(l.phone, waText)} target="_blank" rel="noopener" onClick={() => contact('whatsapp')}><MessageCircle size={15} />WhatsApp</a>
          <a className="adm-btn" href={`tel:+${l.phone}`} onClick={() => contact('call')}><Phone size={15} />Call</a>
          {l.email && <a className="adm-btn" href={`mailto:${l.email}?subject=${encodeURIComponent(`Your catering inquiry ${l.reference}`)}`} onClick={() => contact('email')}><Mail size={15} />Email</a>}
          {d.booking ? <a className="adm-btn-primary" href={`/admin/bookings/${d.booking._id}`}><CalendarCheck size={15} />Booking {d.booking.reference}</a>
            : allowed('bookings.edit') && <button type="button" className="adm-btn-dark" onClick={() => setConverting(true)}><CalendarCheck size={15} />Convert to booking</button>}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <section className="adm-card adm-card-pad">
            <div className="mb-3 flex items-center justify-between"><h2 className="adm-h2">Event details</h2>
              <button type="button" className="adm-btn-ghost" onClick={() => setEditing(true)}><Pencil size={14} />Edit</button></div>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <Item k="WhatsApp" v={displayPkPhone(l.phone)} />
              <Item k="Email" v={l.email} />
              <Item k="Preferred contact" v={l.preferredContact} />
              <Item k="Event" v={l.eventType} />
              <Item k="Date" v={l.eventDate ? `${formatDate(l.eventDate)}${l.eventTime ? ` at ${l.eventTime}` : ''}` : undefined} />
              <Item k="Guests" v={l.guests || undefined} />
              <Item k="Venue" v={l.venue} />
              <Item k="Area" v={[l.area, l.city].filter(Boolean).join(', ')} />
              <Item k="Budget per person" v={l.budgetPerPerson ? formatPKR(l.budgetPerPerson) : undefined} />
              <Item k="Total budget" v={l.totalBudget ? formatPKR(l.totalBudget) : undefined} />
              <Item k="Estimate" v={l.estimatedAmount ? formatPKR(l.estimatedAmount) : undefined} />
            </dl>
            {l.message && <div className="mt-4 rounded bg-[#faf8f3] p-3 text-sm whitespace-pre-line"><span className="adm-label">Requirements</span>{l.message}</div>}
          </section>

          <section className="adm-card adm-card-pad">
            <h2 className="adm-h2 mb-3">Menu requested</h2>
            {l.isCustomMenu || l.customDishes?.length ? (
              <>
                <p className="mb-2 text-sm text-stone">Custom menu built on the website{l.packageSnapshot?.name ? `, alongside the ${l.packageSnapshot.name} package` : ''}.</p>
                <ul className="columns-1 gap-6 text-sm sm:columns-2">{(l.customDishes ?? []).map((x: string) => <li key={x} className="py-0.5">• {x}</li>)}</ul>
              </>
            ) : l.packageSnapshot?.name ? (
              <>
                <p className="text-sm"><strong>{l.packageSnapshot.name}</strong> at {formatPKR(l.packageSnapshot.pricePerHead)} per head (price when the inquiry was sent)</p>
                <ul className="mt-2 columns-1 gap-6 text-sm text-stone sm:columns-2">{(l.packageSnapshot.items ?? []).map((x: string) => <li key={x} className="py-0.5">• {x}</li>)}</ul>
              </>
            ) : <p className="text-sm text-stone">No package or dishes chosen yet.</p>}
          </section>

          {allowed('leads.quote') && <Quotation lead={l} onSaved={load} />}
          <Timeline lead={l} onAdded={load} />
        </div>

        <aside className="space-y-4">
          <section className="adm-card adm-card-pad space-y-3">
            <Field label="Status">
              <select className="adm-input" value={l.status} onChange={(e) => void patch({ status: e.target.value }, 'Status updated.').catch(() => null)}>
                {statuses.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Assigned to">
              <select className="adm-input" value={l.assignedTo?._id ?? ''} onChange={(e) => void patch({ assignedTo: e.target.value || null }, 'Assignment updated.').catch(() => null)}>
                <option value="">Nobody</option>{d.staff.map((s: Any) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <FollowUp value={l.followUpAt} due={due} onSave={(v) => patch({ followUpAt: v }, v ? 'Follow-up set.' : 'Follow-up cleared.')} />
          </section>

          {d.booking && (
            <section className="adm-card adm-card-pad text-sm">
              <h2 className="adm-h2 mb-2">Booking</h2>
              <a className="font-semibold text-ink hover:text-gold-deep" href={`/admin/bookings/${d.booking._id}`}>{d.booking.reference}</a>
              <p className="text-stone">{formatDate(d.booking.eventDate)} · {d.booking.status}</p>
              {allowed('money.view') && <p className="mt-1">Total {formatPKR(d.booking.total)} · balance {formatPKR(d.booking.balance)}</p>}
            </section>
          )}

          <section className="adm-card adm-card-pad text-sm">
            <h2 className="adm-h2 mb-2">Where it came from</h2>
            <dl className="space-y-1.5">
              <Item k="Source" v={l.source} />
              {l.utm?.campaign && <Item k="Campaign" v={[l.utm.source, l.utm.medium, l.utm.campaign].filter(Boolean).join(' / ')} />}
              <Item k="Form page" v={l.formPage} />
              <Item k="First page visited" v={l.landingPage} />
              <Item k="Referrer" v={l.referrer} />
            </dl>
          </section>

          {d.related.length > 0 && (
            <section className="adm-card adm-card-pad text-sm">
              <h2 className="adm-h2 mb-2">Other inquiries from this number</h2>
              <ul className="space-y-1.5">{d.related.map((r: Any) => (
                <li key={r._id}><a className="font-semibold hover:text-gold-deep" href={`/admin/leads/${r._id}`}>{r.reference}</a> <span className="text-stone">· {r.eventType} · {r.status}</span></li>
              ))}</ul>
            </section>
          )}

          <section className="adm-card adm-card-pad text-sm">
            <h2 className="adm-h2 mb-2">Emails</h2>
            {d.emails.length === 0 ? <p className="text-stone">No emails yet.</p> : (
              <ul className="space-y-2">{d.emails.map((m: Any) => (
                <li key={m._id}><div className="flex items-center justify-between gap-2"><span className="truncate">{m.subject}</span><Badge value={m.status} /></div>
                  <span className="text-xs text-stone">{m.to} · {formatShortDate(m.sentAt ?? m.createdAt)}{m.status === 'failed' ? ` · ${m.lastError ?? ''}` : ''}</span></li>
              ))}</ul>
            )}
            <a href="/admin/email" className="mt-3 inline-block text-xs text-gold-deep hover:underline">Email history and retries</a>
          </section>

          <section className="adm-card adm-card-pad">
            {l.archived ? <button type="button" className="adm-btn w-full" onClick={() => void patch({ archived: false }, 'Lead restored.').catch(() => null)}><Archive size={15} />Restore from archive</button>
              : <button type="button" className="adm-btn w-full" onClick={() => { if (confirm('Archive this lead? It will be hidden from the main list but kept with its history.')) void patch({ archived: true }, 'Lead archived.').catch(() => null); }}><Archive size={15} />Archive lead</button>}
          </section>
        </aside>
      </div>

      <Modal open={editing} onClose={() => setEditing(false)} title="Edit inquiry" wide>
        <EditLead lead={l} packages={d.packages} eventTypes={eventTypes} contactMethods={contactMethods}
          onSave={async (body) => { await patch(body, 'Inquiry updated.'); setEditing(false); }} onCancel={() => setEditing(false)} />
      </Modal>

      <Modal open={converting} onClose={() => setConverting(false)} title={`Book ${l.name}`} wide>
        <p className="mb-4 text-sm text-stone">Check the details and price. The menu and price are copied into the booking, so later package changes never change it.</p>
        <BookingForm
          initial={leadToBooking(l, d.packages)} packages={d.packages as PackageOption[]} eventTypes={eventTypes} statuses={bookingStatuses}
          submitLabel="Create booking" showSendConfirmation onCancel={() => setConverting(false)}
          onSubmit={async (body) => {
            const r = await api<{ id: string; reference: string; email?: { sent: boolean; error?: string } }>(`/api/admin/leads/${id}/convert`, { body });
            toast(`Booking ${r.reference} created.${r.email ? (r.email.sent ? ' Confirmation emailed.' : ' The confirmation email is queued for retry.') : ''}`);
            location.href = `/admin/bookings/${r.id}`;
          }} />
      </Modal>
    </div>
  );
}

function leadToBooking(l: Any, packages: Any[]): BookingValues {
  const q = l.quotation?.updatedAt ? l.quotation : null;
  const pkg = packages.find((p) => p.slug === l.packageSnapshot?.slug);
  const items: string[] = q?.items?.length ? q.items : l.customDishes?.length ? l.customDishes : l.packageSnapshot?.items ?? pkg?.items ?? [];
  return {
    customerName: l.name, phone: displayPkPhone(l.phone), email: l.email ?? '', eventType: l.eventType ?? '', eventDate: inputDate(l.eventDate), eventTime: l.eventTime ?? '',
    venue: l.venue ?? '', address: [l.area, l.city].filter(Boolean).join(', '), guests: l.guests, packageSlug: l.packageSnapshot?.slug ?? '',
    packageName: l.isCustomMenu ? 'Custom menu' : l.packageSnapshot?.name ?? '', items,
    pricePerHead: q?.pricePerHead ?? l.packageSnapshot?.pricePerHead ?? '', additionalCharges: q?.additionalCharges ?? [], discount: q?.discount ?? 0,
    status: 'Confirmed', notes: '',
  };
}

function Item({ k, v }: { k: string; v?: string | number | null }) {
  return <div><dt className="text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-stone">{k}</dt><dd className="mt-0.5 break-words">{v === undefined || v === null || v === '' ? <span className="text-stone">—</span> : v}</dd></div>;
}

function FollowUp({ value, due, onSave }: { value?: string; due: number | null; onSave: (v: string | null) => Promise<unknown> }) {
  const [v, setV] = useState(inputDateTime(value));
  useEffect(() => setV(inputDateTime(value)), [value]);
  const quick = (days: number) => {
    const d = new Date(Date.now() + days * 86400_000);
    const s = inputDateTime(d).slice(0, 11) + '11:00';
    setV(s); void onSave(fromInputDateTime(s)).catch(() => null);
  };
  return (
    <div>
      <span className="adm-label">Follow-up</span>
      {value && <p className={`mb-1.5 text-sm font-semibold ${due !== null && due < 0 ? 'text-red-800' : 'text-ink'}`}>{due !== null && due < 0 ? 'Overdue: ' : ''}{formatDate(value, true)}</p>}
      <div className="flex gap-2">
        <input className="adm-input" type="datetime-local" value={v} onChange={(e) => setV(e.target.value)} aria-label="Follow-up date and time" />
        <button type="button" className="adm-btn" disabled={!v} onClick={() => void onSave(fromInputDateTime(v)).catch(() => null)}>Set</button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" className="adm-btn-ghost min-h-7 px-2 text-xs" onClick={() => quick(1)}>Tomorrow</button>
        <button type="button" className="adm-btn-ghost min-h-7 px-2 text-xs" onClick={() => quick(3)}>In 3 days</button>
        <button type="button" className="adm-btn-ghost min-h-7 px-2 text-xs" onClick={() => quick(7)}>Next week</button>
        {value && <button type="button" className="adm-btn-ghost min-h-7 px-2 text-xs" onClick={() => void onSave(null).catch(() => null)}>Clear</button>}
      </div>
    </div>
  );
}

function Quotation({ lead, onSaved }: { lead: Any; onSaved: () => void }) {
  const q = lead.quotation?.updatedAt ? lead.quotation : null;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [v, setV] = useState(() => ({
    pricePerHead: q?.pricePerHead ?? lead.packageSnapshot?.pricePerHead ?? '',
    items: (q?.items?.length ? q.items : lead.customDishes?.length ? lead.customDishes : lead.packageSnapshot?.items ?? []) as string[],
    additionalCharges: (q?.additionalCharges ?? []) as { label: string; amount: number | '' }[],
    discount: q?.discount ?? 0, notes: q?.notes ?? '',
  }));
  const total = Math.max(0, lead.guests * (Number(v.pricePerHead) || 0) + v.additionalCharges.reduce((t, c) => t + (Number(c.amount) || 0), 0) - (Number(v.discount) || 0));

  async function save(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    try {
      await api(`/api/admin/leads/${lead._id}/quotation`, { method: 'PUT', body: {
        pricePerHead: Number(v.pricePerHead), items: v.items.map((s) => s.trim()).filter(Boolean), discount: Number(v.discount) || 0, notes: v.notes,
        additionalCharges: v.additionalCharges.filter((c) => c.label.trim() && c.amount !== '').map((c) => ({ label: c.label.trim(), amount: Number(c.amount) })),
      } });
      toast('Quotation saved.'); setOpen(false); onSaved();
    } catch (err) { toast(errText(err), 'error'); } finally { setBusy(false); }
  }
  async function send() {
    if (!confirm(`Email the quotation PDF to ${lead.email}?`)) return;
    setBusy(true);
    try {
      const r = await api<{ sent: boolean; error?: string }>(`/api/admin/leads/${lead._id}/quotation`, { body: {} });
      toast(r.sent ? `Quotation emailed to ${lead.email}.` : `The email could not be sent yet and will be retried: ${r.error ?? ''}`, r.sent ? 'ok' : 'error');
      onSaved();
    } catch (err) { toast(errText(err), 'error'); } finally { setBusy(false); }
  }

  return (
    <section className="adm-card adm-card-pad">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="adm-h2">Quotation</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="adm-btn" onClick={() => setOpen(true)}><Pencil size={14} />{q ? 'Edit' : 'Prepare quotation'}</button>
          {q && <a className="adm-btn" href={`/api/admin/leads/${lead._id}/quotation`} target="_blank" rel="noopener"><FileDown size={14} />PDF</a>}
          {q && <button type="button" className="adm-btn-dark" disabled={busy || !lead.email} title={lead.email ? '' : 'Add the customer email first'} onClick={send}><Send size={14} />Email to customer</button>}
        </div>
      </div>
      {q ? (
        <div className="text-sm">
          <p><strong className="text-lg tnum">{formatPKR(q.total)}</strong> <span className="text-stone">for {lead.guests} guests at {formatPKR(q.pricePerHead)} per head{q.discount ? `, less ${formatPKR(q.discount)} discount` : ''}</span></p>
          <p className="mt-1 text-xs text-stone">Saved {formatDate(q.updatedAt, true)}{q.sentAt ? ` · emailed ${formatDate(q.sentAt, true)}` : ' · not emailed yet'}{!lead.email ? ' · no customer email: download the PDF and share it on WhatsApp' : ''}</p>
        </div>
      ) : <p className="text-sm text-stone">Prepare a quotation with the price, dishes and any extras. You can download it as a PDF or email it to the customer.</p>}

      <Modal open={open} onClose={() => setOpen(false)} title="Quotation" wide>
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Price per head (PKR)"><input className="adm-input" type="number" min={0} required value={v.pricePerHead} onChange={(e) => setV({ ...v, pricePerHead: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
            <Field label="Guests"><input className="adm-input" value={lead.guests} disabled /></Field>
            <Field label="Discount (PKR)"><input className="adm-input" type="number" min={0} value={v.discount} onChange={(e) => setV({ ...v, discount: e.target.value === '' ? 0 : Number(e.target.value) })} /></Field>
          </div>
          <Field label="Dishes, one per line"><LinesInput value={v.items} onChange={(items) => setV({ ...v, items })} rows={8} /></Field>
          <div>
            <span className="adm-label">Additional charges</span>
            <div className="space-y-2">
              {v.additionalCharges.map((c, i) => (
                <div key={i} className="flex gap-2">
                  <input className="adm-input flex-1" placeholder="Description" value={c.label} onChange={(e) => setV({ ...v, additionalCharges: v.additionalCharges.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} aria-label="Charge description" />
                  <input className="adm-input w-36" type="number" min={0} placeholder="PKR" value={c.amount} onChange={(e) => setV({ ...v, additionalCharges: v.additionalCharges.map((x, j) => (j === i ? { ...x, amount: e.target.value === '' ? '' : Number(e.target.value) } : x)) })} aria-label="Amount" />
                  <button type="button" className="adm-btn-ghost size-9 px-0" aria-label="Remove" onClick={() => setV({ ...v, additionalCharges: v.additionalCharges.filter((_, j) => j !== i) })}><Trash2 size={15} /></button>
                </div>
              ))}
              <button type="button" className="adm-btn" onClick={() => setV({ ...v, additionalCharges: [...v.additionalCharges, { label: '', amount: '' }] })}><Plus size={14} />Add a charge</button>
            </div>
          </div>
          <Field label="Note on the quotation"><textarea className="adm-input" rows={2} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
          <div className="flex items-center justify-between gap-3 rounded bg-[#faf8f3] px-4 py-3">
            <span className="text-sm">Total <strong className="text-base tnum">{formatPKR(total)}</strong></span>
            <div className="flex gap-2"><button type="button" className="adm-btn" onClick={() => setOpen(false)}>Cancel</button><button className="adm-btn-dark" disabled={busy || v.pricePerHead === ''}>{busy ? 'Saving…' : 'Save quotation'}</button></div>
          </div>
        </form>
      </Modal>
    </section>
  );
}

const TL_LABEL: Record<string, string> = { created: 'Received', status: 'Status', note: 'Note', assigned: 'Assigned', follow_up: 'Follow-up', quotation: 'Quotation', email: 'Email', converted: 'Booked', whatsapp: 'WhatsApp', call: 'Call', archived: 'Archive', edited: 'Edited' };

function Timeline({ lead, onAdded }: { lead: Any; onAdded: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  async function add(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try { await api(`/api/admin/leads/${lead._id}/notes`, { body: { text } }); setText(''); toast('Note added.'); onAdded(); }
    catch (err) { toast(errText(err), 'error'); } finally { setBusy(false); }
  }
  const items = [...(lead.timeline ?? [])].reverse();
  return (
    <section className="adm-card adm-card-pad">
      <h2 className="adm-h2 mb-3">Notes and history</h2>
      <form onSubmit={add} className="mb-5 flex flex-col gap-2 sm:flex-row">
        <textarea className="adm-input" rows={2} placeholder="Add a note: what the customer said, what was agreed…" value={text} onChange={(e) => setText(e.target.value)} aria-label="New note" />
        <button className="adm-btn-dark self-end sm:self-stretch" disabled={busy || !text.trim()}>Add note</button>
      </form>
      <ol className="relative space-y-4 border-l border-[#ece6da] pl-5">
        {items.map((t: Any) => (
          <li key={t._id} className="relative">
            <span className={`absolute top-1.5 -left-[25px] size-2.5 rounded-full ${t.type === 'note' ? 'bg-gold-deep' : t.type === 'converted' ? 'bg-emerald-700' : 'bg-[#cfc6b3]'}`} />
            <p className="text-xs text-stone"><span className="font-semibold text-umber">{TL_LABEL[t.type] ?? t.type}</span> · {formatDate(t.at, true)}{t.by ? ` · ${t.by}` : ''}</p>
            <p className={`mt-0.5 text-sm whitespace-pre-line ${t.type === 'note' ? 'rounded bg-[#fffaf0] px-3 py-2' : ''}`}>{t.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function EditLead({ lead, packages, eventTypes, contactMethods, onSave, onCancel }: { lead: Any; packages: Any[]; eventTypes: string[]; contactMethods: string[]; onSave: (b: Record<string, unknown>) => Promise<void>; onCancel: () => void }) {
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const body: Record<string, unknown> = {
      ...f, guests: Number(f.guests), packageSlug: f.packageSlug || null, preferredContact: f.preferredContact || null,
      budgetPerPerson: f.budgetPerPerson ? Number(f.budgetPerPerson) : null, totalBudget: f.totalBudget ? Number(f.totalBudget) : null, eventDate: f.eventDate || null,
    };
    if (body.packageSlug === (lead.packageSnapshot?.slug ?? null)) delete body.packageSlug;
    setBusy(true); setErrors({});
    try { await onSave(body); } catch (err) { setErrors((err as { fieldErrors?: Record<string, string> }).fieldErrors ?? {}); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" noValidate>
      <Field label="Full name" error={errors.name}><input className="adm-input" name="name" defaultValue={lead.name} required /></Field>
      <Field label="WhatsApp number" error={errors.phone}><input className="adm-input" name="phone" defaultValue={displayPkPhone(lead.phone)} required /></Field>
      <Field label="Email" error={errors.email}><input className="adm-input" name="email" type="email" defaultValue={lead.email ?? ''} /></Field>
      <Field label="Event type" error={errors.eventType}><select className="adm-input" name="eventType" defaultValue={lead.eventType}>
        {[...new Set([...eventTypes, lead.eventType])].map((t) => <option key={t}>{t}</option>)}</select></Field>
      <Field label="Event date" error={errors.eventDate}><input className="adm-input" name="eventDate" type="date" defaultValue={inputDate(lead.eventDate)} /></Field>
      <Field label="Event time" error={errors.eventTime}><input className="adm-input" name="eventTime" type="time" defaultValue={lead.eventTime ?? ''} /></Field>
      <Field label="Guests" error={errors.guests}><input className="adm-input" name="guests" type="number" min={1} defaultValue={lead.guests} /></Field>
      <Field label="Venue" error={errors.venue}><input className="adm-input" name="venue" defaultValue={lead.venue ?? ''} /></Field>
      <Field label="Area" error={errors.area}><input className="adm-input" name="area" defaultValue={lead.area ?? ''} /></Field>
      <Field label="City" error={errors.city}><input className="adm-input" name="city" defaultValue={lead.city ?? 'Karachi'} /></Field>
      <Field label="Package" error={errors.packageSlug} hint="Changing it uses today's package price."><select className="adm-input" name="packageSlug" defaultValue={lead.packageSnapshot?.slug ?? ''}>
        <option value="">None</option>{packages.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}</select></Field>
      <Field label="Preferred contact" error={errors.preferredContact}><select className="adm-input" name="preferredContact" defaultValue={lead.preferredContact ?? ''}>
        <option value="">Not given</option>{contactMethods.map((m) => <option key={m}>{m}</option>)}</select></Field>
      <Field label="Budget per person" error={errors.budgetPerPerson}><input className="adm-input" name="budgetPerPerson" type="number" min={0} defaultValue={lead.budgetPerPerson ?? ''} /></Field>
      <Field label="Total budget" error={errors.totalBudget}><input className="adm-input" name="totalBudget" type="number" min={0} defaultValue={lead.totalBudget ?? ''} /></Field>
      <Field label="Requirements" error={errors.message} className="sm:col-span-2 lg:col-span-3"><textarea className="adm-input" name="message" rows={3} defaultValue={lead.message ?? ''} /></Field>
      <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
        <button type="button" className="adm-btn" onClick={onCancel}>Cancel</button>
        <button className="adm-btn-dark" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </div>
    </form>
  );
}
