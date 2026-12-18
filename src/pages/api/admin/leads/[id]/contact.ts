import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, isObjectId, HttpError, requirePermission } from '../../../../../lib/server/api';
import { Lead } from '../../../../../lib/server/models';
import { assertFound } from '../../../../../lib/server/admin';

export const prerender = false;
const schema = z.object({ channel: z.enum(['call', 'whatsapp', 'email']) });
const LABEL = { call: 'Phoned the customer.', whatsapp: 'Opened WhatsApp chat with the customer.', email: 'Opened an email to the customer.' };

/** Records a call or WhatsApp contact on the lead timeline. New leads move to Contacted. */
export const POST: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requirePermission(locals, 'leads.edit');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Lead not found.');
  const { channel } = await readJson(request, schema);
  const lead = assertFound(await Lead.findById(params.id), 'Lead');
  lead.timeline.push({ type: channel === 'call' ? 'call' : channel, text: LABEL[channel], by: s.user.name, at: new Date() });
  if (lead.status === 'New') {
    lead.status = 'Contacted';
    lead.timeline.push({ type: 'status', text: 'Status changed from New to Contacted.', by: s.user.name, at: new Date() });
  }
  await lead.save();
  return json({ ok: true, status: lead.status });
});
