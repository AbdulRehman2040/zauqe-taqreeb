import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, HttpError } from '../../../../lib/server/api';
import { Admin } from '../../../../lib/server/models';
import { logActivity } from '../../../../lib/server/auth';
import { rateLimit, clientIp, hashIp, randomToken, hashToken } from '../../../../lib/server/security';
import { sendNow } from '../../../../lib/server/email';
import { passwordResetEmail } from '../../../../lib/server/email/templates';
import { brandInfo } from '../../../../lib/server/documents';
import { env } from '../../../../lib/server/env';

export const prerender = false;
const MINUTES = 30;
const schema = z.object({ email: z.string().trim().toLowerCase().max(200) });

export const POST: APIRoute = handler(async ({ request, clientAddress }) => {
  const { email } = await readJson(request, schema, 2_000);
  const ip = hashIp(clientIp(request, clientAddress));
  const limit = await rateLimit(`forgot:${ip}`, 5, 3600);
  if (!limit.ok) throw new HttpError(429, 'Too many reset requests. Try again later.');
  const generic = { ok: true, message: 'If that email belongs to an admin account, a reset link is on its way. It expires in 30 minutes.' };
  const admin = await Admin.findOne({ email, active: true });
  if (!admin) return json(generic);
  const perAccount = await rateLimit(`forgot-acct:${String(admin._id)}`, 3, 3600);
  if (!perAccount.ok) return json(generic);
  const token = randomToken(32);
  admin.resetTokenHash = hashToken(token);
  admin.resetTokenExpires = new Date(Date.now() + MINUTES * 60_000);
  await admin.save();
  const url = `${env.siteUrl}/admin/reset-password?token=${encodeURIComponent(token)}`;
  const mail = passwordResetEmail(await brandInfo(), admin.name, url, MINUTES);
  await sendNow({ to: admin.email, subject: mail.subject, html: mail.html, text: mail.text, template: 'password-reset', related: { kind: 'admin', id: String(admin._id) }, maxAttempts: 2 });
  await logActivity({ id: String(admin._id), name: admin.name }, 'password_reset_requested', { kind: 'admin', id: String(admin._id) }, undefined, ip);
  return json(generic);
});
