import type { APIRoute } from 'astro';
import { can } from '../../../../lib/shared/roles';
import { z } from 'zod';
import { handler, json, readJson, pageParams, requirePermission, HttpError, hideMoney } from '../../../../lib/server/api';
import { Booking } from '../../../../lib/server/models';
import { bookingFilter, bookingInput, createBooking } from '../../../../lib/server/admin';
import { logActivity } from '../../../../lib/server/auth';
import { toCsv, csvResponse } from '../../../../lib/server/csv';
import { displayPkPhone } from '../../../../lib/shared/phone';
import { sendBookingEmail } from '../../../../lib/server/booking-emails';

export const prerender = false;

export const GET: APIRoute = handler(async ({ url, locals }) => {
  const s = requirePermission(locals, 'bookings.view');
  const filter = bookingFilter(url);
  const sort: Record<string, 1 | -1> = url.searchParams.get('sort') === 'newest' ? { createdAt: -1 } : url.searchParams.get('sort') === 'past' ? { eventDate: -1 } : { eventDate: 1 };
  if (url.searchParams.get('format') === 'csv') {
    if (!can(s.user.role, 'leads.export')) throw new HttpError(403, 'Your account cannot download data. Ask the owner if you need it.');
    const rows = await Booking.find(filter).sort(sort).limit(20000).lean();
    await logActivity(s.user, 'export', { kind: 'bookings' }, `${rows.length} bookings exported to CSV`);
    return csvResponse(`bookings-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(
      ['Reference', 'Status', 'Customer', 'Phone', 'Email', 'Event type', 'Event date', 'Time', 'Venue', 'Address', 'Guests', 'Menu', 'Price per head', 'Extras', 'Discount', 'Total', 'Paid', 'Balance', 'Payment status', 'Created'],
      rows.map((b) => [b.reference, b.status, b.customerName, displayPkPhone(b.phone), b.email, b.eventType, b.eventDate, b.eventTime, b.venue, b.address, b.guests, b.menu?.packageName,
        b.pricePerHead, (b.additionalCharges ?? []).reduce((t, c) => t + (c.amount ?? 0), 0), b.discount, b.total, b.amountPaid, b.balance, b.paymentStatus, b.createdAt]),
    ));
  }
  const all = url.searchParams.has('month');
  const { page, size, skip } = pageParams(url);
  const q = Booking.find(filter).sort(sort).select('reference customerName phone eventType eventDate eventTime venue guests menu.packageName total amountPaid balance paymentStatus status lead');
  const [items, total] = await Promise.all([all ? q.limit(500).lean() : q.skip(skip).limit(size).lean(), Booking.countDocuments(filter)]);
  return json({ items: hideMoney(items.map((b) => ({ ...b, id: String(b._id) })), can(s.user.role, 'money.view')), total, page, size, money: can(s.user.role, 'money.view') });
});

const schema = bookingInput.extend({ sendConfirmation: z.boolean().optional().default(false) });

export const POST: APIRoute = handler(async ({ request, locals }) => {
  const s = requirePermission(locals, 'bookings.edit');
  const { sendConfirmation, ...input } = await readJson(request, schema);
  const booking = await createBooking(input, s.user.name);
  await logActivity(s.user, 'booking_created', { kind: 'booking', id: String(booking._id), label: booking.reference });
  let email;
  if (sendConfirmation && booking.email && booking.status === 'Confirmed') email = await sendBookingEmail(String(booking._id), 'confirmation');
  return json({ ok: true, id: String(booking._id), reference: booking.reference, email }, 201);
});
