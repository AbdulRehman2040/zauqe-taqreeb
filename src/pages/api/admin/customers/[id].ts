import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readPatch, isObjectId, HttpError, requirePermission, hideMoney } from '../../../../lib/server/api';
import { can } from '../../../../lib/shared/roles';
import { Customer, Lead, Booking } from '../../../../lib/server/models';
import { assertFound, optText } from '../../../../lib/server/admin';
import { logActivity } from '../../../../lib/server/auth';

export const prerender = false;

export const GET: APIRoute = handler(async ({ params, locals }) => {
  const s = requirePermission(locals, 'customers.view');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Customer not found.');
  const c = assertFound(await Customer.findById(params.id).lean(), 'Customer');
  const [leads, bookings] = await Promise.all([
    Lead.find({ $or: [{ customer: c._id }, { phone: c.phone }] }).select('reference eventType eventDate guests status createdAt').sort({ createdAt: -1 }).lean(),
    Booking.find({ $or: [{ customer: c._id }, { phone: c.phone }] }).select('reference eventType eventDate guests total balance status paymentStatus').sort({ eventDate: -1 }).lean(),
  ]);
  return json({ customer: { ...c, id: String(c._id) }, leads, bookings: hideMoney(bookings, can(s.user.role, 'money.view')), money: can(s.user.role, 'money.view') });
});

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.union([z.literal(''), z.email().max(200)]).transform((v) => v || undefined),
  area: optText(120), city: optText(60), notes: optText(3000),
});

export const PATCH: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requirePermission(locals, 'customers.edit');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Customer not found.');
  const d = await readPatch(request, schema);
  const c = assertFound(await Customer.findById(params.id), 'Customer');
  for (const [k, v] of Object.entries(d)) c.set(k, v);
  await c.save();
  await logActivity(s.user, 'customer_updated', { kind: 'customer', id: String(c._id), label: c.name });
  return json({ ok: true });
});

export const DELETE: APIRoute = handler(async ({ params, locals }) => {
  const s = requirePermission(locals, 'customers.edit');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Customer not found.');
  const c = assertFound(await Customer.findById(params.id).lean(), 'Customer');
  const bookingCount = await Booking.countDocuments({ $or: [{ customer: c._id }, { phone: c.phone }] });
  if (bookingCount) throw new HttpError(405, 'This customer has bookings, so the profile is kept for the booking history. Delete the bookings first if you really need to remove it.');
  await Customer.deleteOne({ _id: c._id });
  await logActivity(s.user, 'customer_deleted', { kind: 'customer', id: String(c._id), label: c.name });
  return json({ ok: true });
});
