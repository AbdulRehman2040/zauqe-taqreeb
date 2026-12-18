import type { APIRoute } from 'astro';
import { inquirySchema } from '../../../lib/shared/inquiry-schema';
import { createInquiry, InquiryError } from '../../../lib/server/leads';
import { clientIp, hashIp } from '../../../lib/server/security';
import { dbConfigured } from '../../../lib/server/db';

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export const POST: APIRoute = async ({ request, clientAddress }) => {
  if (!request.headers.get('content-type')?.includes('application/json')) return json({ ok: false, error: 'Unsupported request.' }, 415);
  const len = Number(request.headers.get('content-length') ?? 0);
  if (len > 32_000) return json({ ok: false, error: 'Request too large.' }, 413);

  let body: unknown;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'Invalid request.' }, 400); }

  const parsed = inquirySchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const k = String(issue.path[0] ?? 'form');
      if (!fieldErrors[k]) fieldErrors[k] = issue.message;
    }
    return json({ ok: false, error: 'Please check the highlighted fields.', fieldErrors }, 422);
  }
  if (!dbConfigured()) {
    return json({ ok: false, error: 'Online inquiries are not available right now. Please contact us on WhatsApp or by phone.' }, 503);
  }
  try {
    const result = await createInquiry(parsed.data, { ipHash: hashIp(clientIp(request, clientAddress)), userAgent: request.headers.get('user-agent') ?? '' });
    return json({ ok: true, ...result }, result.duplicate ? 200 : 201);
  } catch (err) {
    if (err instanceof InquiryError) return json({ ok: false, error: err.message, fieldErrors: err.field ? { [err.field]: err.message } : undefined }, err.status);
    console.error('[api/inquiries] failed:', (err as Error).message);
    return json({ ok: false, error: 'We could not save your inquiry just now. Please try again, or contact us on WhatsApp.' }, 500);
  }
};
