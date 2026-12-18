import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, isObjectId, HttpError, requirePermission } from '../../../../../lib/server/api';
import { Booking, Payment, nextReference } from '../../../../../lib/server/models';
import { assertFound, recomputeBooking, isoDate, eventDay } from '../../../../../lib/server/admin';
import { logActivity } from '../../../../../lib/server/auth';
import { PAYMENT_METHODS } from '../../../../../lib/shared/constants';
import { sendPaymentReceipt } from '../../../../../lib/server/booking-emails';

export const prerender = false;

const schema = z.object({
  amount: z.coerce.number().int('Use whole rupees.').min(1, 'Enter an amount.').max(1_000_000_000),
  method: z.enum(PAYMENT_METHODS).default('Cash'),
  kind: z.enum(['Advance', 'Instalment', 'Final', 'Refund']).default('Advance'),
  receivedAt: isoDate.optional(),
  note: z.string().trim().max(500).optional(),
  sendReceipt: z.boolean().optional().default(false),
});

export const POST: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requirePermission(locals, 'payments.record');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Booking not found.');
  const d = await readJson(request, schema);
  const b = assertFound(await Booking.findById(params.id), 'Booking');
  if (d.kind !== 'Refund' && b.total != null && d.amount > (b.balance ?? b.total)) {
    throw new HttpError(422, `This is more than the remaining balance of Rs. ${(b.balance ?? 0).toLocaleString('en-PK')}.`, { fieldErrors: { amount: 'More than the balance' } });
  }
  if (d.kind === 'Refund' && d.amount > (b.amountPaid ?? 0)) throw new HttpError(422, 'A refund cannot be more than the amount paid.', { fieldErrors: { amount: 'More than paid' } });
  const payment = await Payment.create({
    booking: b._id, reference: await nextReference('ZET-PAY'), amount: d.amount, method: d.method, kind: d.kind,
    receivedAt: d.receivedAt ? eventDay(d.receivedAt) : new Date(), note: d.note, recordedBy: s.user.name,
  });
  const updated = await recomputeBooking(String(b._id));
  await logActivity(s.user, 'payment_recorded', { kind: 'booking', id: String(b._id), label: b.reference }, `${d.kind} ${d.amount} PKR (${payment.reference})`);
  let email;
  if (d.sendReceipt && d.kind !== 'Refund') email = await sendPaymentReceipt(String(payment._id));
  return json({ ok: true, id: String(payment._id), reference: payment.reference, balance: updated?.balance, email }, 201);
});
