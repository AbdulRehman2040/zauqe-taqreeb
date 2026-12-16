/**
 * Sends queued and retryable emails. On Vercel the /api/cron/email endpoint does this on a schedule;
 * on your own server you can run this script from cron or keep it running with --watch.
 */
import './_env';
import mongoose from 'mongoose';
import { connectDB } from '../src/lib/server/db';
import { processDueEmails } from '../src/lib/server/email';
import { queueEventReminders } from '../src/lib/server/reminders';

async function tick() {
  const reminders = await queueEventReminders();
  const r = await processDueEmails(25);
  console.log(new Date().toISOString(), `processed ${r.processed}, sent ${r.sent}, failed ${r.failed}, reminders queued ${reminders}`);
}

async function main() {
  await connectDB();
  if (process.argv.includes('--watch')) {
    for (;;) {
      await tick().catch((e) => console.error('tick failed:', e.message));
      await new Promise((r) => setTimeout(r, 60_000));
    }
  }
  await tick();
  await mongoose.disconnect();
}
main().catch(async (e) => { console.error(e.message); await mongoose.disconnect().catch(() => {}); process.exit(1); });
