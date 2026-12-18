import type { APIRoute } from 'astro';
import { progressSchema } from '../../../lib/shared/inquiry-schema';
import { updateInquiryProgress, InquiryError } from '../../../lib/server/leads';
import { dbConfigured } from '../../../lib/server/db';
import { readStep, stepJson } from '../../../lib/server/inquiry-steps';

export const prerender = false;

/** Home page quick quote, step 2: adds the event details to the lead saved at step 1. */
export const POST: APIRoute = async ({ request }) => {
  const parsed = await readStep(request, progressSchema);
  if (!parsed.ok) return parsed.response;
  if (!dbConfigured()) return stepJson({ ok: false, error: 'Online requests are not available right now.' }, 503);
  try {
    const r = await updateInquiryProgress(parsed.data);
    return stepJson({ ok: true, reference: r.reference });
  } catch (err) {
    if (err instanceof InquiryError) return stepJson({ ok: false, error: err.message, fieldErrors: err.field ? { [err.field]: err.message } : undefined }, err.status);
    console.error('[api/inquiries/progress] failed:', (err as Error).message);
    return stepJson({ ok: false, error: 'We could not save that just now. Please try again.' }, 500);
  }
};
