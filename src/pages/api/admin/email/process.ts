import type { APIRoute } from 'astro';
import { handler, json, requirePermission } from '../../../../lib/server/api';
import { processDueEmails } from '../../../../lib/server/email';
import { queueEventReminders } from '../../../../lib/server/reminders';

export const prerender = false;

/** Runs the email queue now (the same job the daily cron runs). */
export const POST: APIRoute = handler(async ({ locals }) => {
  requirePermission(locals, 'email.manage');
  const reminders = await queueEventReminders();
  const result = await processDueEmails(25);
  return json({ ok: true, reminders, ...result });
});
