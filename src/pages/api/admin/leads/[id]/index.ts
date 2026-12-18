import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, isObjectId, HttpError, requirePermission, hideMoney } from '../../../../../lib/server/api';
import { can } from '../../../../../lib/shared/roles';
import { Lead, Booking, EmailLog, Package, Admin } from '../../../../../lib/server/models';
import { staffList, isoDate, optText, eventDay, assertFound } from '../../../../../lib/server/admin';
import { logActivity } from '../../../../../lib/server/auth';
import { LEAD_STATUSES, CONTACT_METHODS } from '../../../../../lib/shared/constants';
import { normalizePkPhone } from '../../../../../lib/shared/phone';
import { formatDate } from '../../../../../lib/shared/format';

export const prerender = false;

export const GET: APIRoute = handler(async ({ params, locals }) => {
  const s = requirePermission(locals, 'leads.view');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Lead not found.');
  const lead = assertFound(await Lead.findById(params.id).populate('assignedTo', 'name').lean(), 'Lead');
  const [booking, emails, related, packages, staff] = await Promise.all([
    lead.booking ? Booking.findById(lead.booking).select('reference status eventDate total balance').lean() : null,
    EmailLog.find({ 'related.id': String(lead._id) }).select('to subject template status attempts lastError sentAt createdAt').sort({ createdAt: -1 }).lean(),
    Lead.find({ phone: lead.phone, _id: { $ne: lead._id } }).select('reference eventType eventDate status createdAt').sort({ createdAt: -1 }).limit(10).lean(),
    Package.find({ archived: false }).select('slug name pricePerHead minGuests items').sort({ order: 1 }).lean(),
    staffList(),
  ]);
  return json({ lead: { ...lead, id: String(lead._id) }, booking: hideMoney(booking, can(s.user.role, 'money.view')), emails, related, packages, staff });
});

const patchSchema = z.object({
  status: z.enum(LEAD_STATUSES).optional(),
  assignedTo: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  followUpAt: z.string().datetime({ offset: true }).nullable().optional(),
  archived: z.boolean().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).refine((v) => !!normalizePkPhone(v), 'Enter a valid Pakistani number').optional(),
  email: z.union([z.literal(''), z.email().max(200)]).nullable().optional(),
  eventType: z.string().trim().min(2).max(60).optional(),
  eventDate: z.union([z.literal(''), isoDate]).nullable().optional(),
  eventTime: optText(10), venue: optText(160), area: optText(120), city: optText(60),
  guests: z.coerce.number().int().min(1).max(20000).optional(),
  packageSlug: z.string().max(80).nullable().optional(),
  budgetPerPerson: z.coerce.number().min(0).max(100000).nullable().optional(),
  totalBudget: z.coerce.number().min(0).max(1e9).nullable().optional(),
  preferredContact: z.enum(CONTACT_METHODS).nullable().optional(),
  message: z.string().max(3000).nullable().optional(),
}).strict();

export const PATCH: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requirePermission(locals, 'leads.edit');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Lead not found.');
  const d = await readJson(request, patchSchema);
  const lead = assertFound(await Lead.findById(params.id), 'Lead');
  const by = s.user.name;
  const push = (type: string, text: string) => lead.timeline.push({ type, text, by, at: new Date() });

  if (d.status && d.status !== lead.status) { push('status', `Status changed from ${lead.status} to ${d.status}.`); lead.status = d.status; }
  if (d.assignedTo !== undefined && String(lead.assignedTo ?? '') !== String(d.assignedTo ?? '')) {
    const a = d.assignedTo ? await Admin.findById(d.assignedTo).select('name').lean() : null;
    if (d.assignedTo && !a) throw new HttpError(422, 'That team member does not exist.');
    lead.set('assignedTo', a?._id ?? null);
    push('assigned', a ? `Assigned to ${a.name}.` : 'Unassigned.');
  }
  if (d.followUpAt !== undefined) {
    lead.set('followUpAt', d.followUpAt ? new Date(d.followUpAt) : null);
    push('follow_up', d.followUpAt ? `Follow-up set for ${formatDate(d.followUpAt, true)}.` : 'Follow-up cleared.');
    if (d.followUpAt && lead.status === 'New') { lead.status = 'Follow-up Required'; }
  }
  if (d.archived !== undefined && d.archived !== lead.archived) { lead.archived = d.archived; push('archived', d.archived ? 'Archived.' : 'Restored from archive.'); }

  const edits: string[] = [];
  const setField = (k: string, v: unknown, label: string) => { lead.set(k, v ?? undefined); edits.push(label); };
  if (d.name) setField('name', d.name, 'name');
  if (d.phone) setField('phone', normalizePkPhone(d.phone), 'phone');
  if (d.email !== undefined) setField('email', d.email || undefined, 'email');
  if (d.eventType) setField('eventType', d.eventType, 'event type');
  if (d.eventDate !== undefined) setField('eventDate', d.eventDate ? eventDay(d.eventDate) : undefined, 'event date');
  for (const k of ['eventTime', 'venue', 'area', 'city'] as const) if (k in d) setField(k, d[k], k);
  if (d.budgetPerPerson !== undefined) setField('budgetPerPerson', d.budgetPerPerson, 'budget');
  if (d.totalBudget !== undefined) setField('totalBudget', d.totalBudget, 'total budget');
  if (d.preferredContact !== undefined) setField('preferredContact', d.preferredContact, 'preferred contact');
  if (d.message !== undefined) setField('message', d.message, 'requirements');
  if (d.guests) setField('guests', d.guests, 'guests');
  if (d.packageSlug !== undefined) {
    if (d.packageSlug) {
      const pkg = assertFound(await Package.findOne({ slug: d.packageSlug }).lean(), 'Package');
      lead.set('package', pkg._id);
      lead.set('packageSnapshot', { slug: pkg.slug, name: pkg.name, pricePerHead: pkg.pricePerHead, minGuests: pkg.minGuests, items: pkg.items });
    } else { lead.set('package', undefined); lead.set('packageSnapshot', undefined); }
    edits.push('package');
  }
  if (edits.length) {
    const pph = lead.packageSnapshot?.pricePerHead;
    lead.estimatedAmount = pph ? pph * lead.guests : undefined;
    push('edited', `Updated ${[...new Set(edits)].join(', ')}.`);
  }
  await lead.save();
  await logActivity(s.user, 'lead_updated', { kind: 'lead', id: String(lead._id), label: lead.reference }, lead.timeline.at(-1)?.text ?? undefined);
  return json({ ok: true });
});
