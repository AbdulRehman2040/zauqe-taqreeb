// Shared helpers for the admin API.
import { z } from 'zod';
import { Admin, Booking, Customer, Lead, Payment, Package, nextReference } from './models';
import { escapeRegex } from './security';
import { normalizePkPhone } from '../shared/phone';
import { computeBookingTotals } from './documents';
import { karachiDayStart, karachiDayEnd, HttpError } from './api';
import { BOOKING_STATUSES, LEAD_STATUSES, LEAD_SOURCES, PAYMENT_STATUSES } from '../shared/constants';

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date');
export const optText = (max: number) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : undefined));
export const money = z.coerce.number().min(0).max(1_000_000_000);
export const charges = z.array(z.object({ label: z.string().trim().min(1).max(120), amount: z.coerce.number().min(0).max(1_000_000_000) })).max(20);

/** Date from YYYY-MM-DD at midday Karachi time (so it never shifts a day in another time zone). */
export const eventDay = (iso: string) => new Date(`${iso}T12:00:00+05:00`);

export async function staffList() {
  const admins = await Admin.find({ active: true }).select('name email role').sort({ name: 1 }).lean();
  return admins.map((a) => ({ id: String(a._id), name: a.name, email: a.email, role: a.role }));
}

export function leadFilter(url: URL, adminId?: string): Record<string, unknown> {
  const p = url.searchParams;
  const f: Record<string, unknown> = {};
  const and: Record<string, unknown>[] = [];
  f.archived = p.get('archived') === '1';
  const q = p.get('q')?.trim().slice(0, 100);
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const phone = normalizePkPhone(q);
    const digits = q.replace(/\D/g, '');
    and.push({ $or: [{ name: rx }, { email: rx }, { reference: rx }, { venue: rx }, { area: rx }, ...(phone ? [{ phone }] : digits.length >= 4 ? [{ phone: new RegExp(escapeRegex(digits.replace(/^0/, ''))) }] : [])] });
  }
  const status = p.get('status');
  if (status && (LEAD_STATUSES as readonly string[]).includes(status)) f.status = status;
  else if (status === 'open') f.status = { $nin: ['Confirmed', 'Lost', 'Cancelled'] };
  const source = p.get('source');
  if (source && (LEAD_SOURCES as readonly string[]).includes(source)) f.source = source;
  const eventType = p.get('eventType');
  if (eventType) f.eventType = eventType.slice(0, 60);
  const pkg = p.get('package');
  if (pkg === 'custom') f.isCustomMenu = true;
  else if (pkg === 'none') and.push({ 'packageSnapshot.slug': { $exists: false } });
  else if (pkg) f['packageSnapshot.slug'] = pkg.slice(0, 80);
  if (p.get('customMenu') === '1') f.isCustomMenu = true;
  if (p.get('unfinished') === '1') f.completed = false;
  const form = p.get('form');
  if (form === 'quote' || form === 'quick' || form === 'contact') f.formType = form;
  const from = p.get('from'), to = p.get('to');
  if ((from && isoDate.safeParse(from).success) || (to && isoDate.safeParse(to).success)) {
    f.createdAt = { ...(from ? { $gte: karachiDayStart(from) } : {}), ...(to ? { $lte: karachiDayEnd(to) } : {}) };
  }
  const evFrom = p.get('eventFrom'), evTo = p.get('eventTo');
  if ((evFrom && isoDate.safeParse(evFrom).success) || (evTo && isoDate.safeParse(evTo).success)) {
    f.eventDate = { ...(evFrom ? { $gte: karachiDayStart(evFrom) } : {}), ...(evTo ? { $lte: karachiDayEnd(evTo) } : {}) };
  }
  const follow = p.get('followUp');
  if (follow === 'overdue') { f.followUpAt = { $lt: new Date() }; f.status = { $nin: ['Confirmed', 'Lost', 'Cancelled'] }; }
  else if (follow === 'pending') { and.push({ $or: [{ followUpAt: { $ne: null } }, { status: 'Follow-up Required' }] }); f.status = { $nin: ['Confirmed', 'Lost', 'Cancelled'] }; f.archived = false; }
  const assigned = p.get('assigned');
  if (assigned === 'me' && adminId) f.assignedTo = adminId;
  else if (assigned === 'none') f.assignedTo = null;
  else if (assigned && /^[a-f\d]{24}$/i.test(assigned)) f.assignedTo = assigned;
  if (and.length) f.$and = and;
  return f;
}

export function bookingFilter(url: URL): Record<string, unknown> {
  const p = url.searchParams;
  const f: Record<string, unknown> = {};
  const q = p.get('q')?.trim().slice(0, 100);
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const phone = normalizePkPhone(q);
    f.$or = [{ customerName: rx }, { reference: rx }, { venue: rx }, { email: rx }, ...(phone ? [{ phone }] : [])];
  }
  const status = p.get('status');
  if (status && (BOOKING_STATUSES as readonly string[]).includes(status)) f.status = status;
  else if (status === 'active') f.status = { $in: ['Confirmed', 'Tentative'] };
  const pay = p.get('payment');
  if (pay && (PAYMENT_STATUSES as readonly string[]).includes(pay)) f.paymentStatus = pay;
  else if (pay === 'due') { f.balance = { $gt: 0 }; if (!f.status) f.status = { $ne: 'Cancelled' }; }
  const from = p.get('from'), to = p.get('to');
  if (from || to) {
    const range: Record<string, Date> = {};
    if (from && isoDate.safeParse(from).success) range.$gte = karachiDayStart(from);
    if (to && isoDate.safeParse(to).success) range.$lte = karachiDayEnd(to);
    if (Object.keys(range).length) f.eventDate = range;
  }
  const month = p.get('month');
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const [y, m] = month.split('-').map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    f.eventDate = { $gte: karachiDayStart(`${month}-01`), $lte: karachiDayEnd(`${month}-${String(last).padStart(2, '0')}`) };
  }
  return f;
}

/** Recomputes paid amount, total and balance from the booking's payments. */
export async function recomputeBooking(bookingId: string) {
  const b = await Booking.findById(bookingId);
  if (!b) return null;
  const pays = await Payment.find({ booking: b._id }).select('amount kind').lean();
  const paid = pays.reduce((s, p) => s + (p.kind === 'Refund' ? -p.amount : p.amount), 0);
  const t = computeBookingTotals(b, Math.max(0, paid));
  b.subtotal = t.subtotal; b.total = t.total; b.amountPaid = t.amountPaid; b.balance = t.balance;
  const refunded = pays.some((p) => p.kind === 'Refund') && paid <= 0 && pays.length > 0;
  b.paymentStatus = refunded ? 'Refunded' : (t.paymentStatus as 'Unpaid' | 'Partially Paid' | 'Paid');
  await b.save();
  return b;
}

export const bookingInput = z.object({
  customerName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).refine((v) => !!normalizePkPhone(v), 'Enter a valid Pakistani number'),
  email: z.union([z.literal(''), z.email().max(200)]).optional().nullable().transform((v) => v || undefined),
  eventType: optText(60),
  eventDate: isoDate,
  eventTime: optText(10),
  venue: optText(160),
  address: optText(300),
  guests: z.coerce.number().int().min(1).max(20000),
  packageSlug: optText(80),
  packageName: optText(120),
  items: z.array(z.string().trim().min(1).max(120)).max(80).default([]),
  pricePerHead: money,
  additionalCharges: charges.default([]),
  discount: money.default(0),
  status: z.enum(BOOKING_STATUSES).default('Confirmed'),
  notes: optText(5000),
});
export type BookingInput = z.output<typeof bookingInput>;

export async function upsertCustomer(name: string, phone: string, email?: string, area?: string) {
  return Customer.findOneAndUpdate(
    { phone },
    { $setOnInsert: { phone, city: 'Karachi' }, $set: { name, ...(email ? { email } : {}), ...(area ? { area } : {}) } },
    { upsert: true, returnDocument: 'after' },
  );
}

export async function createBooking(input: BookingInput, by: string, leadId?: string) {
  const phone = normalizePkPhone(input.phone)!;
  const customer = await upsertCustomer(input.customerName, phone, input.email);
  let packageName = input.packageName;
  if (input.packageSlug && !packageName) {
    const pkg = await Package.findOne({ slug: input.packageSlug }).select('name').lean();
    packageName = pkg?.name;
  }
  const totals = computeBookingTotals(input, 0);
  const booking = await Booking.create({
    reference: await nextReference('ZET-BK'),
    lead: leadId, customer: customer?._id, customerName: input.customerName, phone, email: input.email,
    eventType: input.eventType, eventDate: eventDay(input.eventDate), eventTime: input.eventTime, venue: input.venue, address: input.address,
    guests: input.guests, menu: { packageSlug: input.packageSlug, packageName: packageName ?? (input.items.length ? 'Custom menu' : undefined), items: input.items },
    pricePerHead: input.pricePerHead, additionalCharges: input.additionalCharges, discount: input.discount,
    subtotal: totals.subtotal, total: totals.total, amountPaid: 0, balance: totals.total, paymentStatus: 'Unpaid',
    status: input.status, notes: input.notes, createdBy: by,
  });
  return booking;
}

export function assertFound<T>(v: T, what = 'Record'): NonNullable<T> {
  if (!v) throw new HttpError(404, `${what} not found.`);
  return v as NonNullable<T>;
}

export async function leadIdForBooking(id: string) {
  const l = await Lead.findOne({ booking: id }).select('_id').lean();
  return l ? String(l._id) : undefined;
}
