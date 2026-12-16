import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readPatch, requireOwner, isObjectId, HttpError } from '../../../../lib/server/api';
import { Admin, Session } from '../../../../lib/server/models';
import { assertFound } from '../../../../lib/server/admin';
import { hashPassword, passwordProblem, logActivity } from '../../../../lib/server/auth';

export const prerender = false;
const schema = z.object({ name: z.string().trim().min(2).max(120), role: z.enum(['owner', 'staff']), active: z.boolean(), password: z.string().max(200) });

export const PATCH: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requireOwner(locals);
  if (!isObjectId(params.id)) throw new HttpError(404, 'Account not found.');
  const d = await readPatch(request, schema);
  const a = assertFound(await Admin.findById(params.id), 'Account');
  const self = String(a._id) === s.user.id;
  if (self && (d.active === false || d.role === 'staff')) throw new HttpError(422, 'You cannot deactivate or demote your own account.');
  if ((d.active === false || d.role === 'staff') && a.role === 'owner') {
    const owners = await Admin.countDocuments({ role: 'owner', active: true, _id: { $ne: a._id } });
    if (!owners) throw new HttpError(422, 'Keep at least one active owner account.');
  }
  if (d.name) a.name = d.name;
  if (d.role) a.role = d.role;
  if (d.active !== undefined) a.active = d.active;
  if (d.password) {
    const problem = passwordProblem(d.password);
    if (problem) throw new HttpError(422, problem, { fieldErrors: { password: problem } });
    a.passwordHash = await hashPassword(d.password);
    a.passwordChangedAt = new Date();
  }
  await a.save();
  if (d.active === false || d.password) await Session.deleteMany({ admin: a._id });
  await logActivity(s.user, 'staff_updated', { kind: 'admin', id: String(a._id), label: a.email }, Object.keys(d).filter((k) => k !== 'password').concat(d.password ? ['password reset'] : []).join(', '));
  return json({ ok: true });
});
