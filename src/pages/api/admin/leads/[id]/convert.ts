import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, isObjectId, HttpError, requirePermission } from '../../../../../lib/server/api';
import { Lead } from '../../../../../lib/server/models';
import { assertFound, bookingInput, createBooking } from '../../../../../lib/server/admin';
import { logActivity } from '../../../../../lib/server/auth';
import { sendBookingEmail } from '../../../../../lib/server/booking-emails';

export const prerender = false;

const schema = bookingInput.extend({ sendConfirmation: z.boolean().optional().default(false) });

/** Turns an inquiry into a booking. The menu and prices are copied, so later package changes never alter it. */
export const POST: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requirePermission(locals, 'bookings.edit');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Lead not found.');
  const { sendConfirmation, ...input } = await readJson(request, schema);
  const lead = assertFound(await Lead.findById(params.id), 'Lead');
  if (lead.booking) throw new HttpError(409, 'This inquiry already has a booking.');
  const booking = await createBooking(input, s.user.name, String(lead._id));
  lead.set('booking', booking._id);
  lead.set('customer', booking.customer);
  if (lead.status !== 'Confirmed') lead.timeline.push({ type: 'status', text: `Status changed from ${lead.status} to Confirmed.`, by: s.user.name, at: new Date() });
  lead.status = 'Confirmed';
  lead.set('followUpAt', null);
  lead.timeline.push({ type: 'converted', text: `Converted to booking ${booking.reference}.`, by: s.user.name, at: new Date() });
  await lead.save();
  await logActivity(s.user, 'booking_created', { kind: 'booking', id: String(booking._id), label: booking.reference }, `From inquiry ${lead.reference}`);
  let email: { sent: boolean; error?: string } | undefined;
  if (sendConfirmation && booking.email && booking.status === 'Confirmed') email = await sendBookingEmail(String(booking._id), 'confirmation');
  return json({ ok: true, id: String(booking._id), reference: booking.reference, email }, 201);
});
