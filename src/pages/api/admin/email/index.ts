import type { APIRoute } from 'astro';
import { handler, json, pageParams, requirePermission } from '../../../../lib/server/api';
import { EmailLog } from '../../../../lib/server/models';
import { emailConfigured, emailProvider, env } from '../../../../lib/server/env';
import { escapeRegex } from '../../../../lib/server/security';

export const prerender = false;

export const GET: APIRoute = handler(async ({ url, locals }) => {
  requirePermission(locals, 'email.view');
  const f: Record<string, unknown> = {};
  const status = url.searchParams.get('status');
  if (status && ['pending', 'sending', 'sent', 'failed'].includes(status)) f.status = status;
  const template = url.searchParams.get('template');
  if (template) f.template = template.slice(0, 40);
  const q = url.searchParams.get('q')?.trim().slice(0, 80);
  if (q) f.$or = [{ to: new RegExp(escapeRegex(q), 'i') }, { subject: new RegExp(escapeRegex(q), 'i') }, { 'related.reference': new RegExp(escapeRegex(q), 'i') }];
  const { page, size, skip } = pageParams(url, 30);
  const [items, total, counts] = await Promise.all([
    EmailLog.find(f).sort({ createdAt: -1 }).skip(skip).limit(size).select('-html -text').lean(),
    EmailLog.countDocuments(f),
    EmailLog.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  return json({
    items: items.map((i) => ({ ...i, id: String(i._id), exhausted: i.attempts >= (i.maxAttempts ?? 5) })), total, page, size,
    counts: Object.fromEntries(counts.map((c) => [c._id, c.n])),
    smtp: { configured: emailConfigured(), provider: emailProvider(), host: env.smtpHost, port: env.smtpPort, from: env.emailFrom ? env.emailFrom.replace(/^(.{2}).*(@.*)$/, '$1•••$2') : null },
  });
});
