import bcrypt from 'bcryptjs';
import type { AstroCookies } from 'astro';
import { connectDB } from './db';
import { Admin, Session, ActivityLog } from './models';
import { randomToken, hashToken } from './security';
import { env } from './env';
import { isRole, type Role } from '../shared/roles';

export const SESSION_COOKIE = 'zet_admin';
export const SESSION_HOURS = 12; // absolute lifetime
export const IDLE_MINUTES = 120; // sliding inactivity timeout
const BCRYPT_ROUNDS = 12;

export interface AdminUser { id: string; email: string; name: string; role: Role }
export interface AdminSession { user: AdminUser; csrfToken: string; sessionId: string }

export const hashPassword = (pw: string) => bcrypt.hash(pw, BCRYPT_ROUNDS);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

/** Password rules for admins: 10+ characters with letters and numbers. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 10) return 'Use at least 10 characters.';
  if (pw.length > 200) return 'Use 200 characters or fewer.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use both letters and numbers.';
  return null;
}

const cookieOpts = (maxAgeSeconds: number) => ({
  httpOnly: true,
  secure: env.isProd || env.siteUrl.startsWith('https://'),
  sameSite: 'lax' as const,
  path: '/',
  maxAge: maxAgeSeconds,
});

export async function createSession(cookies: AstroCookies, adminId: string, ip: string, userAgent: string) {
  await connectDB();
  const token = randomToken(32);
  const csrfToken = randomToken(24);
  await Session.create({
    tokenHash: hashToken(token),
    admin: adminId,
    csrfToken,
    expiresAt: new Date(Date.now() + SESSION_HOURS * 3600_000),
    lastSeenAt: new Date(),
    ip,
    userAgent: userAgent.slice(0, 300),
  });
  cookies.set(SESSION_COOKIE, token, cookieOpts(SESSION_HOURS * 3600));
}

export async function getSession(cookies: AstroCookies): Promise<AdminSession | null> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  await connectDB();
  const session = await Session.findOne({ tokenHash: hashToken(token) });
  if (!session) return null;
  const now = Date.now();
  const idleExpired = session.lastSeenAt && now - session.lastSeenAt.getTime() > IDLE_MINUTES * 60_000;
  if (session.expiresAt.getTime() < now || idleExpired) {
    await session.deleteOne();
    cookies.delete(SESSION_COOKIE, { path: '/' });
    return null;
  }
  const admin = await Admin.findById(session.admin).lean();
  if (!admin || !admin.active) {
    await session.deleteOne();
    return null;
  }
  // Sessions issued before a password change are no longer valid.
  if (admin.passwordChangedAt && session.createdAt && session.createdAt < admin.passwordChangedAt) {
    await session.deleteOne();
    return null;
  }
  if (!session.lastSeenAt || now - session.lastSeenAt.getTime() > 60_000) {
    session.lastSeenAt = new Date();
    await session.save();
  }
  return {
    user: { id: String(admin._id), email: admin.email, name: admin.name, role: isRole(admin.role) ? admin.role : 'staff' },
    csrfToken: session.csrfToken,
    sessionId: String(session._id),
  };
}

export async function destroySession(cookies: AstroCookies) {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    await connectDB();
    await Session.deleteOne({ tokenHash: hashToken(token) });
  }
  cookies.delete(SESSION_COOKIE, { path: '/' });
}

export async function logActivity(
  user: Pick<AdminUser, 'id' | 'name'> | null,
  action: string,
  entity?: { kind: string; id?: string; label?: string },
  summary?: string,
  ip?: string,
) {
  try {
    await ActivityLog.create({ admin: user?.id, adminName: user?.name ?? 'System', action, entity, summary, ip });
  } catch (err) {
    console.error('[activity] could not write log', (err as Error).message);
  }
}
