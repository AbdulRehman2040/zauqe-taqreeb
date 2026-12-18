import { connectDB } from './db';
import { Lead, Customer, Package, Dish, AnalyticsEvent, nextReference } from './models';
import { normalizePkPhone } from '../shared/phone';
import { detectSource } from '../shared/constants';
import type { InquiryData, StartData, ProgressData } from '../shared/inquiry-schema';
import { rateLimit, randomToken } from './security';
import crypto from 'node:crypto';
import { sendNow } from './email';
import { adminNotification, customerConfirmation, partialLeadNotification, type LeadEmailData } from './email/templates';
import { brandInfo } from './documents';
import { env } from './env';
import { getPublicData } from './content';

export class InquiryError extends Error {
  constructor(message: string, public status = 400, public field?: string) { super(message); }
}

export interface InquiryResult {
  reference: string;
  duplicate: boolean;
  estimatedAmount: number | null;
  packageName?: string;
  pricePerHead?: number;
  emailSent: boolean;
}

const MIN_FILL_MS = 2500;
const tokenHash = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
/** Unfinished quick quotes are emailed to the team once they have sat this long without being finished. */
const PARTIAL_NOTIFY_AFTER_MS = 20 * 60_000;

async function teamRecipients(): Promise<string[]> {
  const { config } = await getPublicData();
  return config.email.recipients?.length ? config.email.recipients : [env.adminNotificationEmail].filter(Boolean) as string[];
}

/** Quick quote step 1: save who to call straight away, as an unfinished lead. Returns a private token for the next steps. */
export async function startInquiry(data: StartData, ctx: { ipHash: string }): Promise<{ reference: string; token: string; duplicate: boolean }> {
  if (data.website && data.website.trim()) throw new InquiryError('Your details could not be sent.', 400);
  if (data.startedAt && Date.now() - data.startedAt < 1500) throw new InquiryError('Please take a moment to check your details, then try again.', 400);
  await connectDB();

  const phone = normalizePkPhone(data.phone);
  if (!phone) throw new InquiryError('Please enter a valid Pakistani number, e.g. 0323-8234457.', 400, 'phone');

  // A retry with the same key gets the same lead and a fresh token for it.
  const existing = await Lead.findOne({ idempotencyKey: data.idempotencyKey });
  if (existing) {
    if (existing.completed !== false) throw new InquiryError('This request was already sent. Please refresh the page to start a new one.', 409);
    const token = randomToken(24);
    existing.set({ name: data.name, phone, phoneRaw: data.phone, ...(data.email ? { email: data.email } : {}), progressTokenHash: tokenHash(token) });
    await existing.save();
    return { reference: existing.reference, token, duplicate: true };
  }

  const shortWindow = await rateLimit(`inq10m:${ctx.ipHash}`, 5, 600);
  const dayWindow = await rateLimit(`inq1d:${ctx.ipHash}`, 20, 86400);
  if (!shortWindow.ok || !dayWindow.ok) throw new InquiryError('Too many requests from this connection. Please wait a few minutes, or message us on WhatsApp.', 429);

  const source = detectSource(data.utmSource, data.referrer, data.utmMedium);
  const customer = await Customer.findOneAndUpdate(
    { phone },
    { $setOnInsert: { phone, city: 'Karachi' }, $set: { name: data.name, lastLeadAt: new Date(), ...(data.email ? { email: data.email } : {}) }, $inc: { leadCount: 1 } },
    { upsert: true, returnDocument: 'after' },
  );
  const token = randomToken(24);
  const reference = await nextReference('ZET');
  await Lead.create({
    reference, idempotencyKey: data.idempotencyKey,
    name: data.name, phone, phoneRaw: data.phone, email: data.email,
    eventType: 'Not given yet', guests: 0, city: 'Karachi',
    formType: 'quick', completed: false, stage: 'contact', progressTokenHash: tokenHash(token),
    status: 'New', source,
    utm: { source: data.utmSource, medium: data.utmMedium, campaign: data.utmCampaign, term: data.utmTerm, content: data.utmContent },
    referrer: data.referrer, landingPage: data.landingPage, formPage: data.formPage,
    customer: customer?._id,
    timeline: [{ type: 'created', text: `Started the home page quick quote (${source}). Name and phone saved; event details not given yet.`, by: 'Website' }],
    ipHash: ctx.ipHash,
  });
  await AnalyticsEvent.create({ name: 'quick_quote_started', page: data.formPage, source, leadReference: reference }).catch(() => undefined);
  await notifyStalePartials().catch(() => undefined);
  return { reference, token, duplicate: false };
}

/** Quick quote step 2: add the event to the unfinished lead. */
export async function updateInquiryProgress(data: ProgressData): Promise<{ reference: string }> {
  await connectDB();
  const lead = await Lead.findOne({ progressTokenHash: tokenHash(data.leadToken), completed: false });
  if (!lead) throw new InquiryError('Your session ended. Please enter your details again.', 410);
  let eventDate: Date | undefined;
  if (data.eventDate) {
    eventDate = new Date(`${data.eventDate}T12:00:00+05:00`);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (Number.isNaN(eventDate.getTime()) || eventDate.getTime() < today.getTime() - 86400_000) throw new InquiryError('Please choose a date from today onwards.', 400, 'eventDate');
  }
  const first = lead.stage === 'contact';
  lead.set({ eventType: data.eventType, guests: data.guests, eventDate, area: data.area, stage: 'event' });
  if (first) lead.timeline.push({ type: 'updated', text: `Added the event: ${data.eventType}, ${data.guests} guests.`, by: 'Website' });
  await lead.save();
  return { reference: lead.reference };
}

/** Emails the team about quick quotes that were started but not finished. Runs on site traffic and on the daily cron. */
export async function notifyStalePartials(): Promise<number> {
  await connectDB();
  const cutoff = new Date(Date.now() - PARTIAL_NOTIFY_AFTER_MS);
  const leads = await Lead.find({ completed: false, partialNotifiedAt: { $exists: false }, createdAt: { $lte: cutoff }, archived: { $ne: true } }).limit(10);
  if (!leads.length) return 0;
  const recipients = await teamRecipients();
  const brand = await brandInfo();
  let n = 0;
  for (const lead of leads) {
    // Claim the lead first, so two requests at once never email the same lead twice.
    const claimed = await Lead.updateOne({ _id: lead._id, partialNotifiedAt: { $exists: false } }, { $set: { partialNotifiedAt: new Date() } });
    if (!claimed.modifiedCount) continue;
    if (!recipients.length) continue;
    const m = partialLeadNotification(brand, {
      reference: lead.reference, name: lead.name, phone: lead.phone, email: lead.email ?? undefined, stage: lead.stage ?? 'contact',
      eventType: lead.stage === 'event' ? lead.eventType : undefined, guests: lead.guests || undefined, eventDate: lead.eventDate ?? undefined,
      area: lead.area ?? undefined, startedAt: lead.get('createdAt') as Date, adminUrl: `${env.siteUrl}/admin/leads/${lead._id}`,
    });
    await sendNow({ to: recipients, ...m, template: 'partial-lead', related: { kind: 'lead', id: String(lead._id), reference: lead.reference } }).catch(() => undefined);
    n++;
  }
  return n;
}

export async function createInquiry(data: InquiryData, ctx: { ipHash: string; userAgent?: string }): Promise<InquiryResult> {
  // Spam checks: a hidden field bots fill in, and forms submitted faster than a person can type.
  if (data.website && data.website.trim()) throw new InquiryError('Your inquiry could not be sent.', 400);
  if (data.startedAt && Date.now() - data.startedAt < MIN_FILL_MS) throw new InquiryError('Please take a moment to check your details, then send again.', 400);

  await connectDB();

  // The quick quote's last step finishes the lead saved at step 1.
  const partial = data.leadToken ? await Lead.findOne({ progressTokenHash: tokenHash(data.leadToken) }) : null;
  if (data.leadToken && !partial) throw new InquiryError('Your session ended. Please enter your details again.', 410);
  if (partial && partial.completed !== false) {
    return { reference: partial.reference, duplicate: true, estimatedAmount: partial.estimatedAmount ?? null, packageName: partial.packageSnapshot?.name ?? undefined, pricePerHead: partial.packageSnapshot?.pricePerHead ?? undefined, emailSent: true };
  }

  // A retry or double-click with the same key returns the first inquiry instead of creating another.
  const existing = partial ? null : await Lead.findOne({ idempotencyKey: data.idempotencyKey }).lean();
  if (existing) {
    return { reference: existing.reference, duplicate: true, estimatedAmount: existing.estimatedAmount ?? null, packageName: existing.packageSnapshot?.name ?? undefined, pricePerHead: existing.packageSnapshot?.pricePerHead ?? undefined, emailSent: true };
  }

  if (!partial) {
    const shortWindow = await rateLimit(`inq10m:${ctx.ipHash}`, 5, 600);
    const dayWindow = await rateLimit(`inq1d:${ctx.ipHash}`, 20, 86400);
    if (!shortWindow.ok || !dayWindow.ok) throw new InquiryError('Too many inquiries from this connection. Please wait a few minutes, or message us on WhatsApp.', 429);
  }

  const phone = normalizePkPhone(data.phone);
  if (!phone) throw new InquiryError('Please enter a valid Pakistani number, e.g. 0323-8234457.', 400, 'phone');

  // Prices always come from the database, never from the browser.
  let pkg: Awaited<ReturnType<typeof Package.findOne>> | null = null;
  if (data.packageSlug) {
    pkg = await Package.findOne({ slug: String(data.packageSlug), published: true, archived: false });
    if (!pkg) throw new InquiryError('That package is no longer available. Please choose another package.', 400, 'packageSlug');
  }

  let customDishes: string[] = [];
  if (data.customDishes?.length) {
    const names = [...new Set(data.customDishes.map(String))];
    const found = await Dish.find({ name: { $in: names }, available: true }).select('name').lean();
    const known = new Set(found.map((d) => d.name));
    customDishes = names.filter((n) => known.has(n));
  }

  const estimatedAmount = pkg ? data.guests * pkg.pricePerHead : null;
  const source = detectSource(data.utmSource, data.referrer, data.utmMedium);

  let eventDate: Date | undefined;
  if (data.eventDate) {
    eventDate = new Date(`${data.eventDate}T12:00:00+05:00`);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    if (Number.isNaN(eventDate.getTime())) throw new InquiryError('Please choose a valid date.', 400, 'eventDate');
    if (eventDate.getTime() < today.getTime() - 86400_000) throw new InquiryError('The event date is in the past. Please check the date.', 400, 'eventDate');
  }

  const customer = await Customer.findOneAndUpdate(
    { phone },
    {
      $setOnInsert: { phone, city: data.city ?? 'Karachi' },
      $set: { name: data.name, lastLeadAt: new Date(), ...(data.email ? { email: data.email } : {}), ...(data.area ? { area: data.area } : {}) },
      ...(partial ? {} : { $inc: { leadCount: 1 } }),
    },
    { upsert: true, returnDocument: 'after' },
  );

  const reference = partial?.reference ?? await nextReference('ZET');
  const fields = {
      reference,
      idempotencyKey: data.idempotencyKey,
      name: data.name, phone, phoneRaw: data.phone, email: data.email,
      eventType: data.eventType, eventDate, eventTime: data.eventTime, venue: data.venue, area: data.area, city: data.city ?? 'Karachi',
      guests: data.guests,
      package: pkg?._id,
      packageSnapshot: pkg ? { slug: pkg.slug, name: pkg.name, pricePerHead: pkg.pricePerHead, minGuests: pkg.minGuests, items: pkg.items } : undefined,
      budgetPerPerson: data.budgetPerPerson || undefined,
      totalBudget: data.totalBudget || undefined,
      customDishes, isCustomMenu: customDishes.length > 0,
      estimatedAmount: estimatedAmount ?? undefined,
      message: data.message, preferredContact: data.preferredContact, formType: data.formType,
      status: 'New' as const, source,
      utm: { source: data.utmSource, medium: data.utmMedium, campaign: data.utmCampaign, term: data.utmTerm, content: data.utmContent },
      referrer: data.referrer, landingPage: data.landingPage, formPage: data.formPage,
      customer: customer?._id,
      timeline: [{ type: 'created', text: `${data.formType === 'contact' ? 'Contact request' : 'Quote request'} received from the website (${source}).`, by: 'Website' }],
      ipHash: ctx.ipHash,
  };
  let lead;
  if (partial) {
    // Finish the lead saved at step 1: same record, same reference, now complete.
    const { timeline: _t, idempotencyKey: _k, reference: _r, status: _s, ...rest } = fields;
    partial.set({ ...rest, formType: 'quick', completed: true, stage: 'complete' });
    partial.set('progressTokenHash', undefined);
    partial.timeline.push({ type: 'updated', text: `Finished the quick quote: ${pkg ? `${pkg.name} package` : customDishes.length ? 'custom menu' : 'menu not chosen yet'}.`, by: 'Website' });
    lead = await partial.save();
  } else try {
    lead = await Lead.create(fields);
  } catch (err: unknown) {
    if ((err as { code?: number }).code === 11000) {
      const dup = await Lead.findOne({ idempotencyKey: data.idempotencyKey }).lean();
      if (dup) return { reference: dup.reference, duplicate: true, estimatedAmount: dup.estimatedAmount ?? null, emailSent: true };
    }
    throw err;
  }

  // Emails never block or undo a saved inquiry: failures stay queued and are retried.
  let emailSent = false;
  try {
    const brand = await brandInfo();
    const { config } = await getPublicData();
    const emailData: LeadEmailData = {
      reference, name: lead.name, phone, email: lead.email ?? undefined, eventType: lead.eventType, eventDate: lead.eventDate,
      eventTime: lead.eventTime ?? undefined, venue: lead.venue ?? undefined, area: lead.area ?? undefined, city: lead.city ?? undefined,
      guests: lead.guests, packageName: pkg?.name, pricePerHead: pkg?.pricePerHead, customDishes, estimatedAmount,
      message: lead.message ?? undefined, preferredContact: lead.preferredContact ?? undefined, source, formType: data.formType,
      adminUrl: `${env.siteUrl}/admin/leads/${lead._id}`,
    };
    const recipients = config.email.recipients?.length ? config.email.recipients : [env.adminNotificationEmail].filter(Boolean) as string[];
    const jobs: Promise<{ sent: boolean }>[] = [];
    if (recipients.length) {
      const m = adminNotification(brand, emailData);
      jobs.push(sendNow({ to: recipients, ...m, template: 'admin-notification', related: { kind: 'lead', id: String(lead._id), reference } }));
    }
    if (lead.email && config.email.sendCustomerConfirmation !== false) {
      const m = customerConfirmation(brand, emailData);
      jobs.push(sendNow({ to: lead.email, ...m, template: 'customer-confirmation', related: { kind: 'lead', id: String(lead._id), reference } }));
    }
    const results = await Promise.allSettled(jobs);
    emailSent = results.length > 0 && results.every((r) => r.status === 'fulfilled' && r.value.sent);
  } catch (err) {
    console.error('[inquiry] email queueing failed for', reference, (err as Error).message);
  }

  await AnalyticsEvent.create({
    name: 'inquiry_submitted', page: data.formPage, packageSlug: pkg?.slug, guests: data.guests, value: estimatedAmount ?? undefined,
    source, utm: { source: data.utmSource, medium: data.utmMedium, campaign: data.utmCampaign }, referrer: data.referrer, leadReference: reference,
  }).catch(() => undefined);

  await notifyStalePartials().catch(() => undefined);
  return { reference, duplicate: false, estimatedAmount, packageName: pkg?.name, pricePerHead: pkg?.pricePerHead, emailSent };
}
