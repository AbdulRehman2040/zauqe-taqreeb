import type { APIRoute } from 'astro';
import { handler, json, requireAdmin, pageParams } from '../../../../lib/server/api';
import { Customer, Booking } from '../../../../lib/server/models';
import { escapeRegex } from '../../../../lib/server/security';
import { normalizePkPhone, displayPkPhone } from '../../../../lib/shared/phone';
import { toCsv, csvResponse } from '../../../../lib/server/csv';
import { logActivity } from '../../../../lib/server/auth';

export const prerender = false;

export const GET: APIRoute = handler(async ({ url, locals }) => {
  const s = requireAdmin(locals);
  const f: Record<string, unknown> = {};
  const q = url.searchParams.get('q')?.trim().slice(0, 80);
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const phone = normalizePkPhone(q);
    f.$or = [{ name: rx }, { email: rx }, { area: rx }, ...(phone ? [{ phone }] : [])];
  }
  const csv = url.searchParams.get('format') === 'csv';
  const { page, size, skip } = pageParams(url);
  const list = await Customer.find(f).sort({ lastLeadAt: -1, createdAt: -1 }).skip(csv ? 0 : skip).limit(csv ? 20000 : size).lean();
  const stats = await Booking.aggregate([
    { $match: { customer: { $in: list.map((c) => c._id) }, status: { $ne: 'Cancelled' } } },
    { $group: { _id: '$customer', bookings: { $sum: 1 }, value: { $sum: '$total' }, paid: { $sum: '$amountPaid' }, lastEvent: { $max: '$eventDate' } } },
  ]);
  const byId = new Map(stats.map((x) => [String(x._id), x]));
  const items = list.map((c) => ({ ...c, id: String(c._id), bookings: byId.get(String(c._id))?.bookings ?? 0, value: byId.get(String(c._id))?.value ?? 0, paid: byId.get(String(c._id))?.paid ?? 0, lastEvent: byId.get(String(c._id))?.lastEvent ?? null }));
  if (csv) {
    await logActivity(s.user, 'export', { kind: 'customers' }, `${items.length} customers exported`);
    return csvResponse('customers.csv', toCsv(['Name', 'Phone', 'Email', 'Area', 'City', 'Inquiries', 'Bookings', 'Booking value', 'Paid', 'Last inquiry'],
      items.map((c) => [c.name, displayPkPhone(c.phone), c.email, c.area, c.city, c.leadCount, c.bookings, c.value, c.paid, c.lastLeadAt])));
  }
  return json({ items, total: await Customer.countDocuments(f), page, size });
});
