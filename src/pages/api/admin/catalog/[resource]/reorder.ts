import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, objectId, requirePermission } from '../../../../../lib/server/api';
import { getResource } from '../../../../../lib/server/catalog';
import { logActivity } from '../../../../../lib/server/auth';
import { invalidatePublicCache } from '../../../../../lib/server/content';

export const prerender = false;

export const POST: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requirePermission(locals, 'catalog.edit');
  const r = getResource(params.resource);
  const { ids } = await readJson(request, z.object({ ids: z.array(objectId).min(1).max(1000) }));
  await r.model.bulkWrite(ids.map((id, i) => ({ updateOne: { filter: { _id: id }, update: { $set: { order: i + 1 } } } })));
  invalidatePublicCache();
  await logActivity(s.user, `${params.resource}_reordered`, { kind: params.resource! });
  return json({ ok: true });
});
