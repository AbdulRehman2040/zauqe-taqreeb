import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, HttpError } from '../../../../lib/server/api';
import { Admin } from '../../../../lib/server/models';
import { createSession, verifyPassword, logActivity } from '../../../../lib/server/auth';
import { rateLimit, resetRateLimit, clientIp, hashIp, hashToken } from '../../../../lib/server/security';

export const prerender = false;

const schema = z.object({ email: z.string().trim().toLowerCase().max(200), password: z.string().min(1).max(200), next: z.string().max(300).optional() });
// A real bcrypt hash of a random string, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = '$2b$12$XNexpVoQRh4QkhtaNfXnue37/x6nGvzH1f.mzanWCbjxHFxOHbJim';
const WINDOW = 15 * 60;

export const POST: APIRoute = handler(async ({ request, cookies, clientAddress }) => {
  const body = await readJson(request, schema, 5_000);
  const ip = clientIp(request, clientAddress);
  const ipKey = `login-ip:${hashIp(ip)}`;
  const emailKey = `login-email:${hashToken(body.email).slice(0, 32)}`;
  const [byIp, byEmail] = [await rateLimit(ipKey, 20, WINDOW), await rateLimit(emailKey, 6, WINDOW)];
  if (!byIp.ok || !byEmail.ok) {
    throw new HttpError(429, `Too many sign-in attempts. Try again in ${Math.ceil(Math.max(byIp.retryAfter, byEmail.retryAfter) / 60)} minutes.`);
  }
  const admin = await Admin.findOne({ email: body.email });
  const ok = await verifyPassword(body.password, admin?.passwordHash ?? DUMMY_HASH);
  if (!admin || !ok || !admin.active) {
    if (admin) await logActivity({ id: String(admin._id), name: admin.name }, 'login_failed', { kind: 'admin', id: String(admin._id) }, 'Wrong password', hashIp(ip));
    throw new HttpError(401, 'The email or password is not correct.');
  }
  await createSession(cookies, String(admin._id), hashIp(ip), request.headers.get('user-agent') ?? '');
  admin.lastLoginAt = new Date();
  await admin.save();
  await resetRateLimit(emailKey, WINDOW);
  await logActivity({ id: String(admin._id), name: admin.name }, 'login', { kind: 'admin', id: String(admin._id) }, undefined, hashIp(ip));
  const next = body.next && body.next.startsWith('/admin') && !body.next.startsWith('//') ? body.next : '/admin';
  return json({ ok: true, next });
});
