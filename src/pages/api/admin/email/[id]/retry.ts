import type { APIRoute } from 'astro';
import { handler, json, isObjectId, HttpError, requirePermission } from '../../../../../lib/server/api';
import { EmailLog } from '../../../../../lib/server/models';
import { assertFound } from '../../../../../lib/server/admin';
import { deliverEmail } from '../../../../../lib/server/email';
import { emailConfigured } from '../../../../../lib/server/env';
import { logActivity } from '../../../../../lib/server/auth';

export const prerender = false;

/** Sends a failed or pending email again now. */
export const POST: APIRoute = handler(async ({ params, locals }) => {
  const s = requirePermission(locals, 'email.manage');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Email not found.');
  const e = assertFound(await EmailLog.findById(params.id), 'Email');
  if (e.status === 'sent') throw new HttpError(409, 'This email was already sent.');
  if (e.template === 'password-reset') throw new HttpError(409, 'Password reset emails cannot be resent. Ask for a new link instead.');
  if (!emailConfigured()) throw new HttpError(503, 'Email sending is not set up yet. Add RESEND_API_KEY and EMAIL_FROM first.');
  if (e.attempts >= (e.maxAttempts ?? 5)) e.maxAttempts = e.attempts + 1;
  e.status = 'pending';
  e.set('lockedUntil', undefined);
  e.nextAttemptAt = new Date();
  await e.save();
  const res = await deliverEmail(String(e._id));
  await logActivity(s.user, 'email_retried', { kind: 'email', id: String(e._id), label: e.subject }, res.ok ? 'Sent' : res.error);
  return json({ ok: res.ok, error: res.error });
});
