import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, isObjectId, HttpError, requirePermission } from '../../../../../lib/server/api';
import { assertFound } from '../../../../../lib/server/admin';
import { receiptPdfData, brandInfo } from '../../../../../lib/server/documents';
import { renderPdf } from '../../../../../lib/server/pdf';
import { sendPaymentReceipt } from '../../../../../lib/server/booking-emails';
import { logActivity } from '../../../../../lib/server/auth';

export const prerender = false;

export const GET: APIRoute = handler(async ({ params, url, locals }) => {
  requirePermission(locals, 'payments.record');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Payment not found.');
  const data = assertFound(await receiptPdfData(params.id!), 'Payment');
  const pdf = await renderPdf(await brandInfo(), data);
  return new Response(Buffer.from(pdf), { headers: { 'content-type': 'application/pdf', 'content-disposition': `${url.searchParams.get('download') === '1' ? 'attachment' : 'inline'}; filename="${data.number}.pdf"`, 'cache-control': 'no-store' } });
});

export const POST: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requirePermission(locals, 'payments.record');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Payment not found.');
  await readJson(request, z.object({}).passthrough(), 1000);
  const res = await sendPaymentReceipt(params.id!);
  await logActivity(s.user, 'email_sent', { kind: 'payment', id: params.id }, 'Payment receipt');
  return json({ ok: true, sent: res.sent, error: res.sent ? undefined : res.error });
});
