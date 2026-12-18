import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, isObjectId, HttpError, requirePermission } from '../../../../../lib/server/api';
import { Booking } from '../../../../../lib/server/models';
import { assertFound } from '../../../../../lib/server/admin';
import { logActivity } from '../../../../../lib/server/auth';
import { sendBookingEmail } from '../../../../../lib/server/booking-emails';

export const prerender = false;
const schema = z.object({ kind: z.enum(['quotation', 'confirmation', 'invoice', 'reminder']) });

export const POST: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requirePermission(locals, 'bookings.edit');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Booking not found.');
  const { kind } = await readJson(request, schema);
  const b = assertFound(await Booking.findById(params.id).select('reference email').lean(), 'Booking');
  if (!b.email) throw new HttpError(422, 'This booking has no email address. Add one first, or download the PDF.');
  const res = await sendBookingEmail(String(b._id), kind);
  await logActivity(s.user, 'email_sent', { kind: 'booking', id: String(b._id), label: b.reference }, `${kind} to ${b.email}${res.sent ? '' : ' (queued)'}`);
  return json({ ok: true, sent: res.sent, error: res.sent ? undefined : res.error });
});
