import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, requireAdmin, requireOwner, HttpError } from '../../../../lib/server/api';
import { Admin } from '../../../../lib/server/models';
import { hashPassword, passwordProblem, logActivity } from '../../../../lib/server/auth';

export const prerender = false;

export const GET: APIRoute = handler(async ({ locals }) => {
  requireAdmin(locals);
  const admins = await Admin.find().select('name email role active lastLoginAt createdAt').sort({ role: 1, name: 1 }).lean();
  return json({ items: admins.map((a) => ({ ...a, id: String(a._id) })) });
});

const schema = z.object({ name: z.string().trim().min(2).max(120), email: z.email().max(200).transform((v) => v.toLowerCase()), role: z.enum(['owner', 'staff']).default('staff'), password: z.string().max(200) });

/** Owners add team members. There is no public sign-up. */
export const POST: APIRoute = handler(async ({ request, locals }) => {
  const s = requireOwner(locals);
  const d = await readJson(request, schema);
  const problem = passwordProblem(d.password);
  if (problem) throw new HttpError(422, problem, { fieldErrors: { password: problem } });
  if (await Admin.exists({ email: d.email })) throw new HttpError(409, 'An account with that email already exists.');
  const a = await Admin.create({ name: d.name, email: d.email, role: d.role, passwordHash: await hashPassword(d.password), active: true, passwordChangedAt: new Date(Date.now() - 1000) });
  await logActivity(s.user, 'staff_created', { kind: 'admin', id: String(a._id), label: a.email }, d.role);
  return json({ ok: true, id: String(a._id) }, 201);
});
