import type { APIRoute } from 'astro';
import { handler, json, pageParams, requirePermission } from '../../../lib/server/api';
import { ActivityLog } from '../../../lib/server/models';

export const prerender = false;

export const GET: APIRoute = handler(async ({ url, locals }) => {
  requirePermission(locals, 'activity.view');
  const f: Record<string, unknown> = {};
  const action = url.searchParams.get('action');
  if (action) f.action = action.slice(0, 60);
  const { page, size, skip } = pageParams(url, 50);
  const [items, total] = await Promise.all([ActivityLog.find(f).sort({ createdAt: -1 }).skip(skip).limit(size).select('-ip').lean(), ActivityLog.countDocuments(f)]);
  return json({ items: items.map((i) => ({ ...i, id: String(i._id) })), total, page, size });
});
