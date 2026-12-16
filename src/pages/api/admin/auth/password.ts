import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, requireAdmin, HttpError } from '../../../../lib/server/api';
import { Admin, Session } from '../../../../lib/server/models';
import { hashPassword, verifyPassword, passwordProblem, logActivity, createSession } from '../../../../lib/server/auth';
import { clientIp, hashIp } from '../../../../lib/server/security';

export const prerender = false;
const schema = z.object({ current: z.string().max(200), next: z.string().max(200) });

export const POST: APIRoute = handler(async ({ request, locals, cookies, clientAddress }) => {
  const s = requireAdmin(locals);
  const { current, next } = await readJson(request, schema, 2_000);
  const admin = await Admin.findById(s.user.id);
  if (!admin || !(await verifyPassword(current, admin.passwordHash))) throw new HttpError(422, 'Your current password is not correct.', { fieldErrors: { current: 'Not correct' } });
  const problem = passwordProblem(next);
  if (problem) throw new HttpError(422, problem, { fieldErrors: { next: problem } });
  admin.passwordHash = await hashPassword(next);
  admin.passwordChangedAt = new Date(Date.now() - 1000);
  await admin.save();
  // Sign out every other device, then start a fresh session here.
  await Session.deleteMany({ admin: admin._id });
  const ip = hashIp(clientIp(request, clientAddress));
  await createSession(cookies, String(admin._id), ip, request.headers.get('user-agent') ?? '');
  await logActivity(s.user, 'password_changed', { kind: 'admin', id: s.user.id }, undefined, ip);
  return json({ ok: true });
});
