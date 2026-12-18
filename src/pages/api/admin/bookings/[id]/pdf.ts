import type { APIRoute } from 'astro';
import { handler, isObjectId, HttpError, requirePermission } from '../../../../../lib/server/api';
import { assertFound } from '../../../../../lib/server/admin';
import { bookingPdfData, brandInfo } from '../../../../../lib/server/documents';
import { renderPdf } from '../../../../../lib/server/pdf';

export const prerender = false;
const KINDS = ['quotation', 'invoice', 'confirmation'] as const;

export const GET: APIRoute = handler(async ({ params, url, locals }) => {
  requirePermission(locals, 'bookings.view', 'money.view');
  if (!isObjectId(params.id)) throw new HttpError(404, 'Booking not found.');
  const kind = url.searchParams.get('kind') as (typeof KINDS)[number];
  if (!KINDS.includes(kind)) throw new HttpError(400, 'Choose quotation, invoice or confirmation.');
  const data = assertFound(await bookingPdfData(params.id!, kind), 'Booking');
  const pdf = await renderPdf(await brandInfo(), data);
  const disposition = url.searchParams.get('download') === '1' ? 'attachment' : 'inline';
  return new Response(Buffer.from(pdf), { headers: { 'content-type': 'application/pdf', 'content-disposition': `${disposition}; filename="${data.number}${kind === 'confirmation' ? '-confirmation' : ''}.pdf"`, 'cache-control': 'no-store' } });
});
