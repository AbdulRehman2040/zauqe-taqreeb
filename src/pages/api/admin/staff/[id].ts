import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readPatch, requirePermission, isObjectId, HttpError } from '../../../../lib/server/api';
import { Admin, Session } from '../../../../lib/server/models';
import { assertFound } from '../../../../lib/server/admin';
import { hashPassword, passwordProblem, logActivity } from '../../../../lib/server/auth';
import { ROLES, assignableRoles, ROLE_INFO, isRole } from '../../../../lib/shared/roles';

export const prerender = false;
const optText = (max: number) => z.string().trim().max(max).transform((v) => v || undefined);
const schema = z.object({
  name: z.string().trim().min(2).max(120), role: z.enum(ROLES), active: z.boolean(),
  phone: optText(30), title: optText(80), password: z.string().max(200),
});

export const PATCH: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requirePermission(locals, 'staff.manage');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Account not found.');
  const d = await readPatch(request, schema);
  const a = assertFound(await Admin.findById(params.id), 'Account');
  const self = String(a._id) === s.user.id;
  const current = isRole(a.role) ? a.role : 'staff';
  const allowed = assignableRoles(s.user.role);
  if (self) {
    if (d.active === false || (d.role && d.role !== current)) throw new HttpError(422, 'You cannot turn off or change the role of your own account.');
  } else {
    if (!allowed.includes(current)) throw new HttpError(403, `Only the owner can change ${ROLE_INFO[current].label} accounts.`);
    if (d.role && !allowed.includes(d.role)) throw new HttpError(403, `Your account cannot give the ${ROLE_INFO[d.role].label} role.`, { fieldErrors: { role: 'Choose a role you can give.' } });
  }
  if (current === 'owner' && (d.active === false || (d.role && d.role !== 'owner'))) {
    const owners = await Admin.countDocuments({ role: 'owner', active: true, _id: { $ne: a._id } });
    if (!owners) throw new HttpError(422, 'Keep at least one active owner account.');
  }
  if (d.name) a.name = d.name;
  if (d.role) a.role = d.role;
  if (d.active !== undefined) a.active = d.active;
  if ('phone' in d) a.phone = d.phone;
  if ('title' in d) a.title = d.title;
  if (d.password) {
    const problem = passwordProblem(d.password);
    if (problem) throw new HttpError(422, problem, { fieldErrors: { password: problem } });
    a.passwordHash = await hashPassword(d.password);
    a.passwordChangedAt = new Date();
  }
  await a.save();
  if (d.active === false || (d.password && !self)) await Session.deleteMany({ admin: a._id });
  const what = Object.keys(d).filter((k) => k !== 'password').map((k) => (k === 'role' && d.role ? `role ${ROLE_INFO[d.role].label}` : k)).concat(d.password ? ['password reset'] : []).join(', ');
  await logActivity(s.user, 'staff_updated', { kind: 'admin', id: String(a._id), label: a.email }, what);
  return json({ ok: true });
});
