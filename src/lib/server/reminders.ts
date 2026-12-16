import { Booking, EmailLog, WebsiteSettings } from './models';
import { brandInfo, bookingEmailData } from './documents';
import { eventReminderEmail } from './email/templates';
import { queueEmail } from './email';
import { defaultConfig, mergeDeep } from './content';

/** Queues one reminder email per confirmed booking whose event is within the configured number of days. */
export async function queueEventReminders() {
  const cfgDoc = await WebsiteSettings.findOne({ key: 'config' }).lean();
  const cfg = mergeDeep(defaultConfig, cfgDoc?.published);
  const days = Number(cfg.email.reminderDaysBefore) || 0;
  if (days <= 0) return 0;
  const now = new Date();
  const until = new Date(now.getTime() + days * 86_400_000);
  const bookings = await Booking.find({ status: 'Confirmed', eventDate: { $gte: now, $lte: until }, email: { $nin: [null, ''] } }).lean();
  if (!bookings.length) return 0;
  const brand = await brandInfo();
  let queued = 0;
  for (const b of bookings) {
    const exists = await EmailLog.exists({ template: 'event-reminder', 'related.id': String(b._id) });
    if (exists) continue;
    const mail = eventReminderEmail(brand, bookingEmailData(b as never));
    await queueEmail({ to: b.email!, ...mail, template: 'event-reminder', related: { kind: 'booking', id: String(b._id), reference: b.reference } });
    queued++;
  }
  return queued;
}
