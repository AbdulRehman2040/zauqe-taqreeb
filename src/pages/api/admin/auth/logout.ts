import type { APIRoute } from 'astro';
import { handler, json } from '../../../../lib/server/api';
import { destroySession, logActivity } from '../../../../lib/server/auth';

export const prerender = false;

export const POST: APIRoute = handler(async ({ cookies, locals }) => {
  if (locals.admin) await logActivity(locals.admin.user, 'logout');
  await destroySession(cookies);
  return json({ ok: true });
});
