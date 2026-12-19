import { can, pagePermission } from './lib/shared/roles';
import { defineMiddleware } from 'astro:middleware';
import { getSession } from './lib/server/auth';
import { dbConfigured } from './lib/server/db';
import { safeEqual } from './lib/server/security';

const PUBLIC_ADMIN_PAGES = ['/admin/login', '/admin/forgot-password', '/admin/reset-password'];
const PUBLIC_ADMIN_APIS = ['/api/admin/auth/login', '/api/admin/auth/forgot', '/api/admin/auth/reset'];
const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://connect.facebook.net https://www.tiktok.com https://*.tiktokcdn.com https://*.tiktokcdn-us.com https://*.ttwstatic.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://www.facebook.com https://api.cloudinary.com",
  "frame-src 'self' https://www.facebook.com https://www.tiktok.com https://www.googletagmanager.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

function withHeaders(res: Response, isAdmin: boolean) {
  // Responses from some adapters are immutable; copy if needed.
  let out = res;
  try {
    res.headers.set('X-Content-Type-Options', 'nosniff');
  } catch {
    out = new Response(res.body, res);
  }
  const h = out.headers;
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('X-Frame-Options', 'DENY');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  if ((h.get('content-type') ?? '').includes('text/html')) h.set('Content-Security-Policy', CSP);
  if (isAdmin) {
    h.set('Cache-Control', 'no-store');
    h.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return out;
}

const json = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json' } });

/** True when the Origin header names the host this request was sent to (direct, via a proxy, or the configured site). */
function sameOrigin(origin: string, request: Request, url: URL) {
  let host: string;
  try { host = new URL(origin).host.toLowerCase(); } catch { return false; }
  const candidates = [url.host, request.headers.get('host'), request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()];
  return candidates.some((h) => h && h.toLowerCase() === host);
}

export const onRequest = defineMiddleware(async (ctx, next) => {
  const { pathname } = ctx.url;
  const isAdminPage = pathname === '/admin' || pathname.startsWith('/admin/');
  const isAdminApi = pathname.startsWith('/api/admin/');
  const isApi = pathname.startsWith('/api/');

  // Same-origin check for every state-changing API call (defence in depth beside CSRF tokens).
  if (isApi && UNSAFE.has(ctx.request.method)) {
    const origin = ctx.request.headers.get('origin');
    if (origin && !sameOrigin(origin, ctx.request, ctx.url)) {
      return withHeaders(json(403, 'Cross-site request blocked.'), isAdminApi);
    }
  }

  if (!isAdminPage && !isAdminApi) {
    return withHeaders(await next(), false);
  }

  const isPublicAdmin = PUBLIC_ADMIN_PAGES.some((p) => pathname === p) || PUBLIC_ADMIN_APIS.some((p) => pathname === p);

  if (!dbConfigured()) {
    if (isAdminApi) return withHeaders(json(503, 'The database is not configured. Set MONGODB_URI.'), true);
    if (pathname !== '/admin/setup') return withHeaders(ctx.redirect('/admin/setup', 302), true);
    return withHeaders(await next(), true);
  }

  let session = null;
  try {
    session = await getSession(ctx.cookies);
  } catch (err) {
    console.error('[auth] session lookup failed:', (err as Error).message);
    if (isAdminApi) return withHeaders(json(503, 'The database could not be reached. Try again shortly.'), true);
  }
  if (session) ctx.locals.admin = session;

  if (!isPublicAdmin && !session) {
    if (isAdminApi) return withHeaders(json(401, 'Your session has ended. Please sign in again.'), true);
    const nextUrl = pathname === '/admin' ? '' : `?next=${encodeURIComponent(pathname + ctx.url.search)}`;
    return withHeaders(ctx.redirect(`/admin/login${nextUrl}`, 302), true);
  }

  if (session && (pathname === '/admin/login')) {
    return withHeaders(ctx.redirect('/admin', 302), true);
  }

  // Role check for admin pages: someone without access goes back to the dashboard with a note.
  if (session && isAdminPage && !isPublicAdmin) {
    const need = pagePermission(pathname);
    if (need && !can(session.user.role, need)) return withHeaders(ctx.redirect('/admin?denied=1', 302), true);
  }

  // CSRF: every authenticated state-changing request must carry the session's token.
  if (isAdminApi && !isPublicAdmin && UNSAFE.has(ctx.request.method)) {
    const sent = ctx.request.headers.get('x-csrf-token') ?? '';
    if (!session || !sent || !safeEqual(sent, session.csrfToken)) {
      return withHeaders(json(403, 'Security check failed. Reload the page and try again.'), true);
    }
  }

  return withHeaders(await next(), true);
});
