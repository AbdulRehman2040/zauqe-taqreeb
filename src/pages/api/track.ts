import type { APIRoute } from 'astro';
import { z } from 'zod';
import { ANALYTICS_EVENTS, detectSource } from '../../lib/shared/constants';
import { connectDB, dbConfigured } from '../../lib/server/db';
import { AnalyticsEvent, Lead } from '../../lib/server/models';
import { rateLimit, clientIp, hashIp } from '../../lib/server/security';

export const prerender = false;

const s = (n: number) => z.string().max(n).optional();
const schema = z.object({
  name: z.enum(ANALYTICS_EVENTS),
  page: s(300), packageSlug: s(80), guests: z.coerce.number().int().min(0).max(100000).optional().catch(undefined),
  value: z.coerce.number().min(0).max(1e10).optional().catch(undefined), sessionId: s(64), referrer: s(500),
  utmSource: s(120), utmMedium: s(120), utmCampaign: s(160), leadReference: s(40), target: s(40),
});

/** Records anonymous intent events (WhatsApp clicks, calculator use…). No personal data is accepted. */
export const POST: APIRoute = async ({ request, clientAddress }) => {
  const ok = new Response(null, { status: 204 });
  if (!dbConfigured()) return ok;
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return new Response(null, { status: 400 });
    await connectDB();
    const limit = await rateLimit(`trk:${hashIp(clientIp(request, clientAddress))}`, 200, 600);
    if (!limit.ok) return new Response(null, { status: 429 });
    const d = parsed.data;
    await AnalyticsEvent.create({
      name: d.name, page: d.page, packageSlug: d.packageSlug, guests: d.guests, value: d.value, sessionId: d.sessionId,
      referrer: d.referrer, source: detectSource(d.utmSource, d.referrer, d.utmMedium),
      utm: { source: d.utmSource, medium: d.utmMedium, campaign: d.utmCampaign }, leadReference: d.leadReference,
      meta: d.target ? { target: d.target } : undefined,
    });
    // A WhatsApp tap from the success screen marks the lead as continued on WhatsApp.
    if (d.name === 'whatsapp_click' && d.leadReference && /^ZET-\d{4}-\d{5}$/.test(d.leadReference)) {
      await Lead.updateOne(
        { reference: d.leadReference, whatsappContinued: { $ne: true }, createdAt: { $gte: new Date(Date.now() - 86_400_000) } },
        { $set: { whatsappContinued: true }, $push: { timeline: { at: new Date(), type: 'whatsapp', text: 'Customer continued on WhatsApp from the website' } } },
      );
    }
    return ok;
  } catch {
    return ok;
  }
};
