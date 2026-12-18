import type { z } from 'zod';

export const stepJson = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

/** Reads and validates a small JSON body for the quick quote steps. */
export async function readStep<S extends z.ZodType>(request: Request, schema: S): Promise<{ ok: true; data: z.output<S> } | { ok: false; response: Response }> {
  if (!request.headers.get('content-type')?.includes('application/json')) return { ok: false, response: stepJson({ ok: false, error: 'Unsupported request.' }, 415) };
  if (Number(request.headers.get('content-length') ?? 0) > 8_000) return { ok: false, response: stepJson({ ok: false, error: 'Request too large.' }, 413) };
  let body: unknown;
  try { body = await request.json(); } catch { return { ok: false, response: stepJson({ ok: false, error: 'Invalid request.' }, 400) }; }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const k = String(issue.path[0] ?? 'form');
      if (!fieldErrors[k]) fieldErrors[k] = issue.message;
    }
    return { ok: false, response: stepJson({ ok: false, error: 'Please check the highlighted fields.', fieldErrors }, 422) };
  }
  return { ok: true, data: parsed.data };
}
