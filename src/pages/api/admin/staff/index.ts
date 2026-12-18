import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, requireAdmin, requirePermission, HttpError } from '../../../../lib/server/api';
import { Admin } from '../../../../lib/server/models';
import { hashPassword, passwordProblem, logActivity } from '../../../../lib/server/auth';
import { ROLES, can, assignableRoles, ROLE_INFO } from '../../../../lib/shared/roles';

export const prerender = false;

/** Everyone signed in gets names for "assign to"; only account managers see emails and sign-in times. */
export const GET: APIRoute = handler(async ({ locals }) => {
  const s = requireAdmin(locals);
  const full = can(s.user.role, 'staff.manage');
  const admins = await Admin.find(full ? {} : { active: true })
    .select(full ? 'name email role active lastLoginAt createdAt phone title' : 'name role active title').lean();
  const order = (r: string) => ROLES.indexOf(r as (typeof ROLES)[number]);
  admins.sort((a, b) => Number(b.active) - Number(a.active) || order(a.role) - order(b.role) || a.name.localeCompare(b.name));
  return json({ items: admins.map((a) => ({ ...a, id: String(a._id) })), canManage: full, assignable: assignableRoles(s.user.role) });
});

const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);
const schema = z.object({
  name: z.string().trim().min(2, 'Enter their name.').max(120),
  email: z.email('Enter a valid email address.').max(200).transform((v) => v.toLowerCase()),
  role: z.enum(ROLES).default('staff'),
  phone: optText(30), title: optText(80),
  password: z.string().max(200),
});

/** The owner and admins add team members. There is no public sign-up. */
export const POST: APIRoute = handler(async ({ request, locals }) => {
  const s = requirePermission(locals, 'staff.manage');
  const d = await readJson(request, schema);
  if (!assignableRoles(s.user.role).includes(d.role)) throw new HttpError(403, `Your account cannot add ${ROLE_INFO[d.role].label} accounts.`, { fieldErrors: { role: 'Choose a role you can give.' } });
  const problem = passwordProblem(d.password);
  if (problem) throw new HttpError(422, problem, { fieldErrors: { password: problem } });
  if (await Admin.exists({ email: d.email })) throw new HttpError(409, 'An account with that email already exists.', { fieldErrors: { email: 'Already in use.' } });
  const a = await Admin.create({ name: d.name, email: d.email, role: d.role, phone: d.phone, title: d.title, passwordHash: await hashPassword(d.password), active: true, passwordChangedAt: new Date(Date.now() - 1000) });
  await logActivity(s.user, 'staff_created', { kind: 'admin', id: String(a._id), label: a.email }, ROLE_INFO[d.role].label);
  return json({ ok: true, id: String(a._id) }, 201);
});
