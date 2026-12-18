import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, HttpError, requirePermission } from '../../../../lib/server/api';
import { verifySmtp, sendNow } from '../../../../lib/server/email';
import { testEmail } from '../../../../lib/server/email/templates';
import { brandInfo } from '../../../../lib/server/documents';
import { emailConfigured } from '../../../../lib/server/env';
import { logActivity } from '../../../../lib/server/auth';
import { rateLimit } from '../../../../lib/server/security';

export const prerender = false;
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('verify') }),
  z.object({ action: z.literal('send'), to: z.email('Enter a valid email address.').max(200) }),
]);

export const POST: APIRoute = handler(async ({ request, locals }) => {
  const s = requirePermission(locals, 'email.manage');
  const d = await readJson(request, schema);
  if (!emailConfigured()) throw new HttpError(503, 'Email sending is not set up. Add RESEND_API_KEY and EMAIL_FROM in the server settings.');
  if (!(await rateLimit(`smtp-test:${s.user.id}`, 10, 600)).ok) throw new HttpError(429, 'Too many tests. Wait a few minutes.');
  if (d.action === 'verify') {
    const r = await verifySmtp();
    await logActivity(s.user, 'smtp_tested', { kind: 'email' }, r.ok ? 'Connection OK' : r.error);
    return json(r);
  }
  const m = testEmail(await brandInfo(), s.user.name);
  const r = await sendNow({ to: d.to, ...m, template: 'test', maxAttempts: 1 });
  await logActivity(s.user, 'test_email_sent', { kind: 'email' }, `${d.to}: ${r.sent ? 'sent' : r.error}`);
  return json({ ok: r.sent, error: r.error });
});
