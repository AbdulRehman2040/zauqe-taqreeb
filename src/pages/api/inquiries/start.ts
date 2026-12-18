import type { APIRoute } from 'astro';
import { startSchema } from '../../../lib/shared/inquiry-schema';
import { startInquiry, InquiryError } from '../../../lib/server/leads';
import { clientIp, hashIp } from '../../../lib/server/security';
import { dbConfigured } from '../../../lib/server/db';
import { readStep, stepJson } from '../../../lib/server/inquiry-steps';

export const prerender = false;

/** Home page quick quote, step 1: saves the name and number straight away as an unfinished lead. */
export const POST: APIRoute = async ({ request, clientAddress }) => {
  const parsed = await readStep(request, startSchema);
  if (!parsed.ok) return parsed.response;
  if (!dbConfigured()) return stepJson({ ok: false, error: 'Online requests are not available right now. Please contact us on WhatsApp or by phone.' }, 503);
  try {
    const r = await startInquiry(parsed.data, { ipHash: hashIp(clientIp(request, clientAddress)) });
    return stepJson({ ok: true, reference: r.reference, token: r.token }, r.duplicate ? 200 : 201);
  } catch (err) {
    if (err instanceof InquiryError) return stepJson({ ok: false, error: err.message, fieldErrors: err.field ? { [err.field]: err.message } : undefined }, err.status);
    console.error('[api/inquiries/start] failed:', (err as Error).message);
    return stepJson({ ok: false, error: 'We could not save your details just now. Please try again, or contact us on WhatsApp.' }, 500);
  }
};
