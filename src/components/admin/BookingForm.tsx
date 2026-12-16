import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatPKR, errText, toast } from './lib';
import { Field, LinesInput } from './ui';

export interface PackageOption { slug: string; name: string; pricePerHead: number; items: string[] }
export interface BookingValues {
  customerName: string; phone: string; email: string; eventType: string; eventDate: string; eventTime: string; venue: string; address: string;
  guests: number | ''; packageSlug: string; packageName: string; items: string[]; pricePerHead: number | ''; additionalCharges: { label: string; amount: number | '' }[];
  discount: number | ''; status: string; notes: string;
}
export const emptyBooking: BookingValues = {
  customerName: '', phone: '', email: '', eventType: '', eventDate: '', eventTime: '', venue: '', address: '', guests: '', packageSlug: '', packageName: '',
  items: [], pricePerHead: '', additionalCharges: [], discount: 0, status: 'Confirmed', notes: '',
};

interface Props {
  initial: BookingValues; packages: PackageOption[]; eventTypes: string[]; statuses: string[];
  submitLabel: string; showSendConfirmation?: boolean; onSubmit: (body: Record<string, unknown>) => Promise<void>; onCancel?: () => void;
}

export default function BookingForm({ initial, packages, eventTypes, statuses, submitLabel, showSendConfirmation = false, onSubmit, onCancel }: Props) {
  const [v, setV] = useState<BookingValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [sendConfirmation, setSendConfirmation] = useState(false);
  const set = <K extends keyof BookingValues>(k: K, val: BookingValues[K]) => setV((x) => ({ ...x, [k]: val }));

  const totals = useMemo(() => {
    const subtotal = (Number(v.guests) || 0) * (Number(v.pricePerHead) || 0);
    const extras = v.additionalCharges.reduce((t, c) => t + (Number(c.amount) || 0), 0);
    return { subtotal, extras, total: Math.max(0, subtotal + extras - (Number(v.discount) || 0)) };
  }, [v]);

  function pickPackage(slug: string) {
    const p = packages.find((x) => x.slug === slug);
    if (!p) { setV((x) => ({ ...x, packageSlug: '', packageName: x.packageName || 'Custom menu' })); return; }
    setV((x) => ({ ...x, packageSlug: p.slug, packageName: p.name, items: [...p.items], pricePerHead: p.pricePerHead }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErrors({});
    try {
      await onSubmit({
        ...v, guests: Number(v.guests), pricePerHead: Number(v.pricePerHead), discount: Number(v.discount) || 0,
        items: v.items.map((s) => s.trim()).filter(Boolean),
        additionalCharges: v.additionalCharges.filter((c) => c.label.trim() && c.amount !== '').map((c) => ({ label: c.label.trim(), amount: Number(c.amount) })),
        ...(showSendConfirmation ? { sendConfirmation } : {}),
      });
    } catch (err) {
      setErrors((err as { fieldErrors?: Record<string, string> }).fieldErrors ?? {});
      toast(errText(err), 'error');
    } finally { setBusy(false); }
  }

  const input = (k: keyof BookingValues, props: Record<string, unknown> = {}) => (
    <input className="adm-input" value={v[k] as string | number} aria-invalid={!!errors[k]} onChange={(e) => set(k, (props.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value) as never)} {...props} />
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="adm-h2 mb-2">Customer and event</legend>
        <Field label="Customer name *" error={errors.customerName}>{input('customerName', { required: true })}</Field>
        <Field label="WhatsApp / phone *" error={errors.phone}>{input('phone', { required: true, inputMode: 'tel' })}</Field>
        <Field label="Email" error={errors.email} hint="Needed for emailed confirmations and receipts">{input('email', { type: 'email' })}</Field>
        <Field label="Event type" error={errors.eventType}>
          <select className="adm-input" value={v.eventType} onChange={(e) => set('eventType', e.target.value)}>
            <option value="">Choose…</option>{eventTypes.map((t) => <option key={t}>{t}</option>)}
            {v.eventType && !eventTypes.includes(v.eventType) && <option>{v.eventType}</option>}
          </select>
        </Field>
        <Field label="Event date *" error={errors.eventDate}>{input('eventDate', { type: 'date', required: true })}</Field>
        <Field label="Event time" error={errors.eventTime}>{input('eventTime', { type: 'time' })}</Field>
        <Field label="Venue" error={errors.venue}>{input('venue')}</Field>
        <Field label="Address" error={errors.address} className="lg:col-span-2">{input('address')}</Field>
        <Field label="Guests *" error={errors.guests}>{input('guests', { type: 'number', min: 1, required: true })}</Field>
        <Field label="Status" error={errors.status}>
          <select className="adm-input" value={v.status} onChange={(e) => set('status', e.target.value)}>{statuses.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
      </fieldset>

      <fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="adm-h2 mb-2">Menu and price</legend>
        <Field label="Start from a package" hint="Copies its dishes and current price. You can change both.">
          <select className="adm-input" value={v.packageSlug} onChange={(e) => pickPackage(e.target.value)}>
            <option value="">Custom menu</option>{packages.map((p) => <option key={p.slug} value={p.slug}>{p.name} · {formatPKR(p.pricePerHead)}</option>)}
          </select>
        </Field>
        <Field label="Menu name on documents" error={errors.packageName}>{input('packageName', { placeholder: 'Custom menu' })}</Field>
        <Field label="Price per head (PKR) *" error={errors.pricePerHead}>{input('pricePerHead', { type: 'number', min: 0, required: true })}</Field>
        <Field label="Dishes, one per line" error={errors.items} className="sm:col-span-2 lg:col-span-3">
          <LinesInput value={v.items} onChange={(x) => set('items', x)} rows={6} />
        </Field>
        <div className="sm:col-span-2 lg:col-span-3">
          <span className="adm-label">Additional charges</span>
          <div className="space-y-2">
            {v.additionalCharges.map((c, i) => (
              <div key={i} className="flex gap-2">
                <input className="adm-input flex-1" placeholder="For example: Live BBQ counter" value={c.label} aria-label="Charge description"
                  onChange={(e) => set('additionalCharges', v.additionalCharges.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                <input className="adm-input w-36" type="number" min={0} placeholder="PKR" value={c.amount} aria-label="Amount"
                  onChange={(e) => set('additionalCharges', v.additionalCharges.map((x, j) => (j === i ? { ...x, amount: e.target.value === '' ? '' : Number(e.target.value) } : x)))} />
                <button type="button" className="adm-btn-ghost size-9 px-0" aria-label="Remove charge" onClick={() => set('additionalCharges', v.additionalCharges.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
              </div>
            ))}
            <button type="button" className="adm-btn" onClick={() => set('additionalCharges', [...v.additionalCharges, { label: '', amount: '' }])}><Plus size={14} />Add a charge</button>
          </div>
        </div>
        <Field label="Discount (PKR)" error={errors.discount}>{input('discount', { type: 'number', min: 0 })}</Field>
        <Field label="Internal notes" error={errors.notes} className="sm:col-span-2">
          <textarea className="adm-input" rows={2} value={v.notes} onChange={(e) => set('notes', e.target.value)} />
        </Field>
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md bg-[#faf8f3] px-4 py-3">
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div><dt className="inline text-stone">Food: </dt><dd className="inline font-semibold tnum">{formatPKR(totals.subtotal)}</dd></div>
          <div><dt className="inline text-stone">Extras: </dt><dd className="inline font-semibold tnum">{formatPKR(totals.extras)}</dd></div>
          <div><dt className="inline text-stone">Total: </dt><dd className="inline text-base font-bold text-ink tnum">{formatPKR(totals.total)}</dd></div>
        </dl>
        <div className="flex flex-wrap items-center gap-3">
          {showSendConfirmation && (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sendConfirmation} disabled={!v.email} onChange={(e) => setSendConfirmation(e.target.checked)} />
              Email the booking confirmation{!v.email && ' (add an email first)'}</label>
          )}
          {onCancel && <button type="button" className="adm-btn" onClick={onCancel}>Cancel</button>}
          <button className="adm-btn-dark" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
        </div>
      </div>
    </form>
  );
}
