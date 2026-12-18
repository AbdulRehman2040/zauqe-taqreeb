import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, isObjectId, HttpError, requirePermission } from '../../../../../lib/server/api';
import { Lead } from '../../../../../lib/server/models';
import { assertFound } from '../../../../../lib/server/admin';
import { logActivity } from '../../../../../lib/server/auth';

export const prerender = false;
const schema = z.object({ text: z.string().trim().min(1, 'Write a note first.').max(2000) });

export const POST: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requirePermission(locals, 'leads.edit');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Lead not found.');
  const { text } = await readJson(request, schema);
  const lead = assertFound(await Lead.findById(params.id), 'Lead');
  lead.notes.push({ text, by: s.user.name, at: new Date() });
  lead.timeline.push({ type: 'note', text, by: s.user.name, at: new Date() });
  await lead.save();
  await logActivity(s.user, 'lead_note', { kind: 'lead', id: String(lead._id), label: lead.reference });
  return json({ ok: true }, 201);
});
