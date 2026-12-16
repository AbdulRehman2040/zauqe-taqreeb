import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, HttpError } from '../../../../lib/server/api';
import { Admin, Session, EmailLog } from '../../../../lib/server/models';
import { hashPassword, passwordProblem, logActivity } from '../../../../lib/server/auth';
import { rateLimit, clientIp, hashIp, hashToken } from '../../../../lib/server/security';

export const prerender = false;
const schema = z.object({ token: z.string().min(20).max(100), password: z.string().max(200) });

export const POST: APIRoute = handler(async ({ request, clientAddress }) => {
  const { token, password } = await readJson(request, schema, 2_000);
  const ip = hashIp(clientIp(request, clientAddress));
  if (!(await rateLimit(`reset:${ip}`, 10, 3600)).ok) throw new HttpError(429, 'Too many attempts. Try again later.');
  const admin = await Admin.findOne({ resetTokenHash: hashToken(token), resetTokenExpires: { $gt: new Date() }, active: true });
  if (!admin) throw new HttpError(400, 'This reset link is no longer valid. Ask for a new one.');
  const problem = passwordProblem(password);
  if (problem) throw new HttpError(422, problem, { fieldErrors: { password: problem } });
  admin.passwordHash = await hashPassword(password);
  admin.passwordChangedAt = new Date();
  admin.resetTokenHash = undefined;
  admin.resetTokenExpires = undefined;
  await admin.save();
  await Session.deleteMany({ admin: admin._id });
  // The reset email held a working link; clear its stored copy now that it is used.
  await EmailLog.updateMany({ template: 'password-reset', 'related.id': String(admin._id) }, { $set: { html: '(removed after use)', text: '(removed after use)' } });
  await logActivity({ id: String(admin._id), name: admin.name }, 'password_reset', { kind: 'admin', id: String(admin._id) }, undefined, ip);
  return json({ ok: true });
});
