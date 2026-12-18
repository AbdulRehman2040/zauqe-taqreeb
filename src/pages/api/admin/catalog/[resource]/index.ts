import type { APIRoute } from 'astro';
import { handler, json, readJson, requireAdmin, requirePermission } from '../../../../../lib/server/api';
import { getResource, slugify } from '../../../../../lib/server/catalog';
import { logActivity } from '../../../../../lib/server/auth';
import { invalidatePublicCache } from '../../../../../lib/server/content';
import { escapeRegex } from '../../../../../lib/server/security';

export const prerender = false;

export const GET: APIRoute = handler(async ({ params, url, locals }) => {
  requireAdmin(locals);
  const r = getResource(params.resource);
  const filter: Record<string, unknown> = {};
  const q = url.searchParams.get('q')?.trim().slice(0, 80);
  if (q && r.search) filter.$or = r.search.map((k) => ({ [k]: new RegExp(escapeRegex(q), 'i') }));
  const items = await r.model.find(filter).sort(r.sort).limit(1000).lean();
  return json({ items: items.map((i: Record<string, unknown>) => ({ ...i, id: String(i._id) })) });
});

export const POST: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requirePermission(locals, 'catalog.edit');
  const r = getResource(params.resource);
  let data = (await readJson(request, r.create, 500_000)) as Record<string, unknown>;
  if (r.slugFrom && !data.slug) data.slug = slugify(String(data[r.slugFrom] ?? '')) || `item-${Date.now()}`;
  if (data.order === undefined) {
    const last = await r.model.findOne().sort({ order: -1 }).select('order').lean() as { order?: number } | null;
    data.order = (last?.order ?? 0) + 1;
  }
  if (r.beforeSave) data = await r.beforeSave(data, null, s.user.name);
  const doc = await r.model.create(data);
  invalidatePublicCache();
  await logActivity(s.user, `${params.resource}_created`, { kind: params.resource!, id: String(doc._id), label: String(data.name ?? data.title ?? data.caption ?? '') });
  return json({ ok: true, id: String(doc._id) }, 201);
});
