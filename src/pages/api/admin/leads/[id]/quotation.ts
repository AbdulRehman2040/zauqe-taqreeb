import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, isObjectId, HttpError, requirePermission } from '../../../../../lib/server/api';
import { Lead } from '../../../../../lib/server/models';
import { assertFound, charges, money } from '../../../../../lib/server/admin';
import { logActivity } from '../../../../../lib/server/auth';
import { leadQuotationPdfData, brandInfo, computeBookingTotals } from '../../../../../lib/server/documents';
import { renderPdf } from '../../../../../lib/server/pdf';
import { sendNow } from '../../../../../lib/server/email';
import { quotationEmail } from '../../../../../lib/server/email/templates';

export const prerender = false;

const saveSchema = z.object({
  pricePerHead: money,
  items: z.array(z.string().trim().min(1).max(120)).max(80).default([]),
  additionalCharges: charges.default([]),
  discount: money.default(0),
  notes: z.string().trim().max(1000).optional().default(''),
});

/** Downloads the quotation PDF for this inquiry. */
export const GET: APIRoute = handler(async ({ params, locals, url }) => {
  requirePermission(locals, 'leads.view');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Lead not found.');
  const data = assertFound(await leadQuotationPdfData(params.id!), 'Lead');
  const pdf = await renderPdf(await brandInfo(), data);
  const disposition = url.searchParams.get('download') === '1' ? 'attachment' : 'inline';
  return new Response(Buffer.from(pdf), { headers: { 'content-type': 'application/pdf', 'content-disposition': `${disposition}; filename="${data.number}.pdf"`, 'cache-control': 'no-store' } });
});

/** Saves the quotation (price, menu, extras, discount) on the lead. */
export const PUT: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requirePermission(locals, 'leads.quote');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Lead not found.');
  const d = await readJson(request, saveSchema);
  const lead = assertFound(await Lead.findById(params.id), 'Lead');
  const totals = computeBookingTotals({ guests: lead.guests, pricePerHead: d.pricePerHead, additionalCharges: d.additionalCharges, discount: d.discount }, 0);
  lead.set('quotation', { ...d, total: totals.total, updatedAt: new Date(), sentAt: lead.quotation?.sentAt });
  lead.timeline.push({ type: 'quotation', text: `Quotation prepared: ${totals.total.toLocaleString('en-PK')} PKR for ${lead.guests} guests.`, by: s.user.name, at: new Date() });
  await lead.save();
  await logActivity(s.user, 'quotation_saved', { kind: 'lead', id: String(lead._id), label: lead.reference });
  return json({ ok: true, total: totals.total });
});

/** Emails the saved quotation (with PDF) to the customer. */
export const POST: APIRoute = handler(async ({ params, locals }) => {
  const s = requirePermission(locals, 'leads.quote');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Lead not found.');
  const lead = assertFound(await Lead.findById(params.id), 'Lead');
  if (!lead.email) throw new HttpError(422, 'This customer has no email address. Add one, or download the PDF and send it on WhatsApp.');
  if (!lead.quotation?.updatedAt) throw new HttpError(422, 'Save the quotation first.');
  const data = assertFound(await leadQuotationPdfData(String(lead._id)), 'Lead');
  const mail = quotationEmail(await brandInfo(), {
    reference: data.number, customerName: lead.name, eventType: lead.eventType, eventDate: lead.eventDate ?? '', eventTime: lead.eventTime ?? undefined,
    venue: data.event.venue, guests: lead.guests, packageName: data.menu.packageName, items: data.menu.items, pricePerHead: data.pricePerHead,
    total: data.total, amountPaid: 0, balance: data.total, additionalCharges: data.additionalCharges, discount: data.discount, validDays: 7,
  });
  const res = await sendNow({
    to: lead.email, ...mail, template: 'quotation', related: { kind: 'lead', id: String(lead._id), reference: lead.reference },
    attachments: [{ filename: `${data.number}.pdf`, kind: 'quotation-lead', refId: String(lead._id) }],
  });
  lead.set('quotation.sentAt', new Date());
  if (['New', 'Contacted', 'Follow-up Required'].includes(lead.status)) {
    lead.timeline.push({ type: 'status', text: `Status changed from ${lead.status} to Quotation Sent.`, by: s.user.name, at: new Date() });
    lead.status = 'Quotation Sent';
  }
  lead.timeline.push({ type: 'email', text: res.sent ? `Quotation emailed to ${lead.email}.` : `Quotation queued for ${lead.email}; it will be retried (${res.error ?? 'not sent yet'}).`, by: s.user.name, at: new Date() });
  await lead.save();
  await logActivity(s.user, 'quotation_sent', { kind: 'lead', id: String(lead._id), label: lead.reference });
  return json({ ok: true, sent: res.sent, error: res.sent ? undefined : res.error });
});
