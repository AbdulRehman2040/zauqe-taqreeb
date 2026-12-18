import { z } from 'zod';
import { DatabaseNotConfiguredError, connectDB } from './db';
import type { APIContext } from 'astro';
import type { AdminSession } from './auth';
import { can, ROLE_INFO, PERMISSIONS, type Permission } from '../shared/roles';

export class HttpError extends Error {
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) { super(message); }
}

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });

export const fail = (status: number, error: string, extra: Record<string, unknown> = {}) => json({ error, ...extra }, status);

export async function readJson<T extends z.ZodType>(request: Request, schema: T, maxBytes = 200_000): Promise<z.output<T>> {
  return (await readJsonWithRaw(request, schema, maxBytes)).data;
}

/**
 * For PATCH requests: validates against schema.partial() and keeps only the fields the client sent,
 * so defaults in the schema never overwrite values that were not part of the change.
 */
export async function readPatch<T extends z.ZodObject>(request: Request, schema: T, maxBytes = 200_000): Promise<Partial<z.output<T>>> {
  const { data, raw } = await readJsonWithRaw(request, schema.partial(), maxBytes);
  const sent = raw && typeof raw === 'object' ? new Set(Object.keys(raw as object)) : new Set<string>();
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) if (sent.has(k)) out[k] = v;
  return out as Partial<z.output<T>>;
}

async function readJsonWithRaw<T extends z.ZodType>(request: Request, schema: T, maxBytes: number): Promise<{ data: z.output<T>; raw: unknown }> {
  const type = request.headers.get('content-type') ?? '';
  if (!type.includes('application/json')) throw new HttpError(415, 'Send the request as JSON.');
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, 'The request is too large.');
  let raw: unknown;
  try { raw = text ? JSON.parse(text) : {}; } catch { throw new HttpError(400, 'The request could not be read.'); }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || '_';
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    throw new HttpError(422, 'Some fields need attention.', { fieldErrors });
  }
  return { data: parsed.data, raw };
}

export function requireAdmin(locals: App.Locals): AdminSession {
  if (!locals.admin) throw new HttpError(401, 'Your session has ended. Please sign in again.');
  return locals.admin;
}

export function requireOwner(locals: App.Locals): AdminSession {
  const s = requireAdmin(locals);
  if (s.user.role !== 'owner') throw new HttpError(403, 'Only the owner account can do this.');
  return s;
}

/** Signed in, and the account's role allows this. Checked on the server for every admin request. */
export function requirePermission(locals: App.Locals, ...perms: Permission[]): AdminSession {
  const s = requireAdmin(locals);
  const missing = perms.find((p) => !can(s.user.role, p));
  if (missing) throw new HttpError(403, `Your account (${ROLE_INFO[s.user.role]?.label ?? 'Staff'}) cannot do this: ${PERMISSIONS[missing].toLowerCase()}. Ask the owner if you need it.`);
  return s;
}

type Handler = (ctx: APIContext) => Promise<Response>;

/** Wraps an endpoint: connects to MongoDB and turns errors into friendly JSON. */
export function handler(fn: Handler): Handler {
  return async (ctx) => {
    try {
      await connectDB();
      return await fn(ctx);
    } catch (err) {
      if (err instanceof HttpError) return fail(err.status, err.message, err.extra);
      if (err instanceof DatabaseNotConfiguredError) return fail(503, 'The database is not configured.');
      const e = err as { name?: string; code?: number; message?: string };
      if (e?.code === 11000) return fail(409, 'That already exists. Use a different name or slug.');
      if (e?.name === 'ValidationError' || e?.name === 'CastError') return fail(422, 'Some values are not valid.');
      if (e?.name === 'MongooseServerSelectionError' || e?.name === 'MongoNetworkError') return fail(503, 'The database could not be reached. Try again shortly.');
      console.error('[api]', ctx.url.pathname, e?.name, e?.message);
      return fail(500, 'Something went wrong. Please try again.');
    }
  };
}

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
export const isObjectId = (v: unknown): v is string => typeof v === 'string' && /^[a-f\d]{24}$/i.test(v);

export const pageParams = (url: URL, defSize = 25) => {
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
  const size = Math.min(200, Math.max(1, Number(url.searchParams.get('size')) || defSize));
  return { page, size, skip: (page - 1) * size };
};

/** Parses YYYY-MM-DD as a Karachi calendar day (UTC+5). */
export function karachiDayStart(iso: string) {
  return new Date(`${iso}T00:00:00+05:00`);
}
export function karachiDayEnd(iso: string) {
  return new Date(`${iso}T23:59:59.999+05:00`);
}
export function todayKarachi() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
}

const MONEY_KEYS = new Set(['total', 'amountPaid', 'balance', 'pricePerHead', 'additionalCharges', 'discount', 'value', 'paid', 'subtotal']);
/** Removes prices and payment amounts for accounts without money.view (Staff). */
export function hideMoney<T>(x: T, show: boolean): T {
  if (show || x == null || typeof x !== 'object') return x;
  if (Array.isArray(x)) return x.map((v) => hideMoney(v, false)) as T;
  if (x instanceof Date) return x;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    if (MONEY_KEYS.has(k)) continue;
    out[k] = v && typeof v === 'object' && !(v instanceof Date) && !('_bsontype' in (v as object)) ? hideMoney(v, false) : v;
  }
  return out as T;
}
