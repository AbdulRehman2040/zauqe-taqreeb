import crypto from 'node:crypto';
import { RateLimit } from './models';
import { env } from './env';

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

/** HMAC with SESSION_SECRET, so a leaked database alone cannot be used to forge tokens. */
export function hashToken(token: string) {
  const secret = env.sessionSecret;
  if (!secret) throw new Error('SESSION_SECRET is not set');
  return crypto.createHmac('sha256', secret).update(token).digest('hex');
}

export const safeEqual = (a: string, b: string) => {
  const ab = Buffer.from(a), bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
};

/** One-way hash of the IP so rate limiting works without storing raw IPs. */
export const hashIp = (ip: string | undefined) =>
  crypto.createHash('sha256').update(`${ip ?? 'unknown'}|${env.sessionSecret ?? 'zet'}`).digest('hex').slice(0, 32);

export function clientIp(request: Request, fallback?: string) {
  const fwd = request.headers.get('x-forwarded-for');
  return (fwd ? fwd.split(',')[0].trim() : request.headers.get('x-real-ip')) || fallback || 'unknown';
}

/**
 * Fixed-window rate limit stored in MongoDB, so it holds across serverless instances.
 * Returns true when the request is allowed.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<{ ok: boolean; retryAfter: number }> {
  const windowStart = Math.floor(Date.now() / 1000 / windowSeconds) * windowSeconds;
  const id = `${key}:${windowStart}`;
  const expiresAt = new Date((windowStart + windowSeconds) * 1000);
  const doc = await RateLimit.findOneAndUpdate(
    { _id: id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
    { upsert: true, returnDocument: 'after' },
  ).lean();
  const count = doc?.count ?? 1;
  return { ok: count <= limit, retryAfter: Math.max(1, windowStart + windowSeconds - Math.floor(Date.now() / 1000)) };
}

export async function resetRateLimit(key: string, windowSeconds: number) {
  const windowStart = Math.floor(Date.now() / 1000 / windowSeconds) * windowSeconds;
  await RateLimit.deleteOne({ _id: `${key}:${windowStart}` });
}

/** Escapes text for safe use inside HTML emails and PDFs. */
export const escapeHtml = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Escapes a value for a regular expression (used for admin search). */
export const escapeRegex = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
