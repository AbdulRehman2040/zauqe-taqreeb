import type { APIRoute } from 'astro';
import { handler, json, readPatch, isObjectId, HttpError, requirePermission, hideMoney } from '../../../../../lib/server/api';
import { can } from '../../../../../lib/shared/roles';
import { Booking, Payment, EmailLog, Lead, Package } from '../../../../../lib/server/models';
import { assertFound, bookingInput, eventDay, recomputeBooking, upsertCustomer } from '../../../../../lib/server/admin';
import { logActivity } from '../../../../../lib/server/auth';
import { normalizePkPhone } from '../../../../../lib/shared/phone';

export const prerender = false;

export const GET: APIRoute = handler(async ({ params, locals }) => {
  const s = requirePermission(locals, 'bookings.view');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Booking not found.');
  const booking = assertFound(await Booking.findById(params.id).lean(), 'Booking');
  const [payments, emails, lead, packages] = await Promise.all([
    Payment.find({ booking: booking._id }).sort({ receivedAt: 1 }).lean(),
    EmailLog.find({ 'related.id': String(booking._id) }).select('to subject template status attempts lastError sentAt createdAt').sort({ createdAt: -1 }).lean(),
    booking.lead ? Lead.findById(booking.lead).select('reference').lean() : null,
    Package.find({ archived: false }).select('slug name pricePerHead items').sort({ order: 1 }).lean(),
  ]);
  const money = can(s.user.role, 'money.view');
  return json({ booking: hideMoney({ ...booking, id: String(booking._id) }, money), payments: money ? payments : [], emails, lead, packages: hideMoney(packages, money), money });
});

export const PATCH: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requirePermission(locals, 'bookings.edit');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Booking not found.');
  const d = await readPatch(request, bookingInput);
  const b = assertFound(await Booking.findById(params.id), 'Booking');
  const before = b.status;
  if (d.customerName) b.customerName = d.customerName;
  if (d.phone) b.phone = normalizePkPhone(d.phone)!;
  if (d.email !== undefined) b.set('email', d.email);
  for (const k of ['eventType', 'eventTime', 'venue', 'address', 'notes'] as const) if (k in d) b.set(k, d[k]);
  if (d.eventDate) b.eventDate = eventDay(d.eventDate);
  if (d.guests) b.guests = d.guests;
  if (d.pricePerHead !== undefined) b.pricePerHead = d.pricePerHead;
  if (d.additionalCharges) b.set('additionalCharges', d.additionalCharges);
  if (d.discount !== undefined) b.discount = d.discount;
  if (d.status) b.status = d.status;
  if (d.items || d.packageName !== undefined || d.packageSlug !== undefined) {
    b.set('menu', { packageSlug: d.packageSlug ?? b.menu?.packageSlug, packageName: d.packageName ?? b.menu?.packageName, items: d.items ?? b.menu?.items ?? [] });
  }
  await b.save();
  if (d.customerName || d.phone || d.email) {
    const c = await upsertCustomer(b.customerName, b.phone, b.email ?? undefined);
    if (c && String(c._id) !== String(b.customer)) { b.set('customer', c._id); await b.save(); }
  }
  await recomputeBooking(String(b._id));
  if (d.status && d.status !== before && b.lead) {
    const leadStatus = d.status === 'Cancelled' ? 'Cancelled' : 'Confirmed';
    await Lead.updateOne({ _id: b.lead }, { $set: { status: leadStatus }, $push: { timeline: { type: 'status', text: `Booking ${b.reference} marked ${d.status}.`, by: s.user.name, at: new Date() } } });
  }
  await logActivity(s.user, 'booking_updated', { kind: 'booking', id: String(b._id), label: b.reference }, d.status && d.status !== before ? `Status ${before} → ${d.status}` : undefined);
  return json({ ok: true });
});
