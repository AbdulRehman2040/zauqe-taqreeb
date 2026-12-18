import type { APIRoute } from 'astro';
import { connectDB, dbConfigured } from '../../../lib/server/db';
import { processDueEmails } from '../../../lib/server/email';
import { queueEventReminders } from '../../../lib/server/reminders';
import { notifyStalePartials } from '../../../lib/server/leads';
import { env } from '../../../lib/server/env';
import { safeEqual } from '../../../lib/server/security';

/** Called by Vercel Cron (see vercel.json). Requires Authorization: Bearer CRON_SECRET. */
export const GET: APIRoute = async ({ request }) => {
  const secret = env.cronSecret;
  const auth = request.headers.get('authorization') ?? '';
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return new Response('Unauthorized', { status: 401 });
  if (!dbConfigured()) return new Response('Database not configured', { status: 503 });
  await connectDB();
  const reminders = await queueEventReminders();
  const unfinished = await notifyStalePartials().catch(() => 0);
  const result = await processDueEmails(25);
  return new Response(JSON.stringify({ ...result, reminders, unfinished }), { headers: { 'content-type': 'application/json' } });
};
