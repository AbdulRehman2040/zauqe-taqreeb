import type { APIRoute } from 'astro';
import { handler, json, isObjectId, HttpError, requirePermission } from '../../../../../lib/server/api';
import { EmailLog } from '../../../../../lib/server/models';
import { assertFound } from '../../../../../lib/server/admin';

export const prerender = false;

export const GET: APIRoute = handler(async ({ params, locals }) => {
  requirePermission(locals, 'email.view');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Email not found.');
  const e = assertFound(await EmailLog.findById(params.id).lean(), 'Email');
  // Password reset emails carry a working link, so their content is never shown in the panel.
  const hidden = e.template === 'password-reset';
  return json({ ...e, id: String(e._id), html: hidden ? null : e.html, text: hidden ? null : e.text });
});
