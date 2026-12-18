import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, objectId, requirePermission } from '../../../../lib/server/api';
import { Package } from '../../../../lib/server/models';
import { assertFound } from '../../../../lib/server/admin';
import { logActivity } from '../../../../lib/server/auth';

export const prerender = false;

/** Copies a package as an unpublished draft. */
export const POST: APIRoute = handler(async ({ request, locals }) => {
  const s = requirePermission(locals, 'catalog.edit');
  const { id } = await readJson(request, z.object({ id: objectId }));
  const src = assertFound(await Package.findById(id).lean(), 'Package');
  let slug = `${src.slug}-copy`;
  for (let n = 2; await Package.exists({ slug }); n++) slug = `${src.slug}-copy-${n}`;
  const last = await Package.findOne().sort({ order: -1 }).select('order').lean();
  const { _id, createdAt, updatedAt, priceHistory, ...rest } = src as typeof src & { createdAt?: Date; updatedAt?: Date };
  void _id; void createdAt; void updatedAt; void priceHistory;
  const copy = await Package.create({ ...rest, slug, name: `${src.name} (copy)`, published: false, featured: false, archived: false, order: (last?.order ?? 0) + 1 });
  await logActivity(s.user, 'packages_duplicated', { kind: 'packages', id: String(copy._id), label: copy.name });
  return json({ ok: true, id: String(copy._id) }, 201);
});
