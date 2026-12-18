import type { APIRoute } from 'astro';
import { can } from '../../../../lib/shared/roles';
import { z } from 'zod';
import { handler, json, readJson, pageParams, requirePermission, HttpError } from '../../../../lib/server/api';
import { Lead, Package, nextReference } from '../../../../lib/server/models';
import { leadFilter, staffList, upsertCustomer, isoDate, optText, eventDay } from '../../../../lib/server/admin';
import { logActivity } from '../../../../lib/server/auth';
import { toCsv, csvResponse } from '../../../../lib/server/csv';
import { normalizePkPhone, displayPkPhone } from '../../../../lib/shared/phone';
import { LEAD_SOURCES } from '../../../../lib/shared/constants';

export const prerender = false;

const SORTS: Record<string, Record<string, 1 | -1>> = {
  newest: { createdAt: -1 }, oldest: { createdAt: 1 }, event: { eventDate: 1 }, followup: { followUpAt: 1 }, guests: { guests: -1 },
};

export const GET: APIRoute = handler(async ({ url, locals }) => {
  const s = requirePermission(locals, 'leads.view');
  const filter = leadFilter(url, s.user.id);
  const sort = SORTS[url.searchParams.get('sort') ?? 'newest'] ?? SORTS.newest;
  if (url.searchParams.get('format') === 'csv') {
    if (!can(s.user.role, 'leads.export')) throw new HttpError(403, 'Your account cannot download data. Ask the owner if you need it.');
    const rows = await Lead.find(filter).sort(sort).limit(20000).populate('assignedTo', 'name').lean();
    await logActivity(s.user, 'export', { kind: 'leads' }, `${rows.length} leads exported to CSV`);
    const csv = toCsv(
      ['Reference', 'Received', 'Status', 'Name', 'WhatsApp', 'Email', 'Event type', 'Event date', 'Event time', 'Guests', 'Venue', 'Area', 'City', 'Package', 'Price per head', 'Estimate', 'Custom dishes', 'Budget per person', 'Total budget', 'Preferred contact', 'Source', 'UTM campaign', 'Assigned to', 'Follow-up', 'Message'],
      rows.map((l) => [l.reference, l.createdAt, l.status, l.name, displayPkPhone(l.phone), l.email, l.eventType, l.eventDate, l.eventTime, l.guests, l.venue, l.area, l.city,
        l.packageSnapshot?.name, l.packageSnapshot?.pricePerHead, l.estimatedAmount, l.customDishes, l.budgetPerPerson, l.totalBudget, l.preferredContact, l.source, l.utm?.campaign,
        (l.assignedTo as unknown as { name?: string } | null)?.name, l.followUpAt, l.message]),
    );
    return csvResponse(`leads-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  }
  const { page, size, skip } = pageParams(url);
  const [items, total] = await Promise.all([
    Lead.find(filter).sort(sort).skip(skip).limit(size)
      .select('reference name phone email eventType eventDate guests packageSnapshot.name packageSnapshot.slug isCustomMenu formType completed stage estimatedAmount status source followUpAt assignedTo createdAt archived booking whatsappContinued')
      .populate('assignedTo', 'name').lean(),
    Lead.countDocuments(filter),
  ]);
  return json({
    items: items.map((l) => ({ ...l, id: String(l._id), assignedTo: l.assignedTo ? { id: String((l.assignedTo as unknown as { _id: unknown })._id), name: (l.assignedTo as unknown as { name: string }).name } : null })),
    total, page, size, staff: await staffList(),
  });
});

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).refine((v) => !!normalizePkPhone(v), 'Enter a valid Pakistani number'),
  email: z.union([z.literal(''), z.email().max(200)]).optional().transform((v) => v || undefined),
  eventType: z.string().trim().min(2).max(60),
  guests: z.coerce.number().int().min(1).max(20000),
  eventDate: z.union([z.literal(''), isoDate]).optional().transform((v) => v || undefined),
  eventTime: optText(10), venue: optText(160), area: optText(120),
  packageSlug: optText(80),
  source: z.enum(LEAD_SOURCES).default('Phone'),
  message: optText(3000),
});

/** Adds an inquiry that came in by phone, WhatsApp or in person. */
export const POST: APIRoute = handler(async ({ request, locals }) => {
  const s = requirePermission(locals, 'leads.create');
  const d = await readJson(request, createSchema);
  const phone = normalizePkPhone(d.phone)!;
  const pkg = d.packageSlug ? await Package.findOne({ slug: d.packageSlug }).lean() : null;
  const customer = await upsertCustomer(d.name, phone, d.email, d.area);
  if (customer) { customer.leadCount = (customer.leadCount ?? 0) + 1; customer.lastLeadAt = new Date(); await customer.save(); }
  const lead = await Lead.create({
    reference: await nextReference('ZET'), name: d.name, phone, phoneRaw: d.phone, email: d.email, eventType: d.eventType, guests: d.guests,
    eventDate: d.eventDate ? eventDay(d.eventDate) : undefined, eventTime: d.eventTime, venue: d.venue, area: d.area,
    package: pkg?._id, packageSnapshot: pkg ? { slug: pkg.slug, name: pkg.name, pricePerHead: pkg.pricePerHead, minGuests: pkg.minGuests, items: pkg.items } : undefined,
    estimatedAmount: pkg ? pkg.pricePerHead * d.guests : undefined, message: d.message, source: d.source, status: 'New',
    customer: customer?._id, formPage: 'admin',
    timeline: [{ type: 'created', text: `Added by ${s.user.name} (${d.source}).`, by: s.user.name }],
  });
  await logActivity(s.user, 'lead_created', { kind: 'lead', id: String(lead._id), label: lead.reference });
  return json({ ok: true, id: String(lead._id), reference: lead.reference }, 201);
});
