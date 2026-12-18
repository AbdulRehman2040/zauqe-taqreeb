import type { APIRoute } from 'astro';
import { handler, json, isObjectId, HttpError, requirePermission } from '../../../../../lib/server/api';
import { Payment } from '../../../../../lib/server/models';
import { assertFound, recomputeBooking } from '../../../../../lib/server/admin';
import { logActivity } from '../../../../../lib/server/auth';

export const prerender = false;

/** Removes a payment entered by mistake (owner only). */
export const DELETE: APIRoute = handler(async ({ params, locals }) => {
  const s = requirePermission(locals, 'payments.delete');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Payment not found.');
  const p = assertFound(await Payment.findById(params.id), 'Payment');
  await p.deleteOne();
  await recomputeBooking(String(p.booking));
  await logActivity(s.user, 'payment_deleted', { kind: 'booking', id: String(p.booking), label: p.reference }, `${p.kind} ${p.amount} PKR removed`);
  return json({ ok: true });
});
