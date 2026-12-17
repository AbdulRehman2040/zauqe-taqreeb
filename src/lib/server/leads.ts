import { connectDB } from './db';
import { Lead, Customer, Package, Dish, AnalyticsEvent, nextReference } from './models';
import { normalizePkPhone } from '../shared/phone';
import { detectSource } from '../shared/constants';
import type { InquiryData } from '../shared/inquiry-schema';
import { rateLimit } from './security';
import { sendNow } from './email';
import { adminNotification, customerConfirmation, type LeadEmailData } from './email/templates';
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

export async function createInquiry(data: InquiryData, ctx: { ipHash: string; userAgent?: string }): Promise<InquiryResult> {
  // Spam checks: a hidden field bots fill in, and forms submitted faster than a person can type.
  if (data.website && data.website.trim()) throw new InquiryError('Your inquiry could not be sent.', 400);
  if (data.startedAt && Date.now() - data.startedAt < MIN_FILL_MS) throw new InquiryError('Please take a moment to check your details, then send again.', 400);

  await connectDB();

  // A retry or double-click with the same key returns the first inquiry instead of creating another.
  const existing = await Lead.findOne({ idempotencyKey: data.idempotencyKey }).lean();
  if (existing) {
    return { reference: existing.reference, duplicate: true, estimatedAmount: existing.estimatedAmount ?? null, packageName: existing.packageSnapshot?.name ?? undefined, pricePerHead: existing.packageSnapshot?.pricePerHead ?? undefined, emailSent: true };
  }

  const shortWindow = await rateLimit(`inq10m:${ctx.ipHash}`, 5, 600);
  const dayWindow = await rateLimit(`inq1d:${ctx.ipHash}`, 20, 86400);
  if (!shortWindow.ok || !dayWindow.ok) throw new InquiryError('Too many inquiries from this connection. Please wait a few minutes, or message us on WhatsApp.', 429);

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
      $inc: { leadCount: 1 },
    },
    { upsert: true, returnDocument: 'after' },
  );

  const reference = await nextReference('ZET');
  let lead;
  try {
    lead = await Lead.create({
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
      status: 'New', source,
      utm: { source: data.utmSource, medium: data.utmMedium, campaign: data.utmCampaign, term: data.utmTerm, content: data.utmContent },
      referrer: data.referrer, landingPage: data.landingPage, formPage: data.formPage,
      customer: customer?._id,
      timeline: [{ type: 'created', text: `${data.formType === 'contact' ? 'Contact request' : 'Quote request'} received from the website (${source}).`, by: 'Website' }],
      ipHash: ctx.ipHash,
    });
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

  return { reference, duplicate: false, estimatedAmount, packageName: pkg?.name, pricePerHead: pkg?.pricePerHead, emailSent };
}
