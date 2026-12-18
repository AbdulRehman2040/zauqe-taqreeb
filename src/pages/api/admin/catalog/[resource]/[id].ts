import type { APIRoute } from 'astro';
import { handler, json, readPatch, isObjectId, HttpError, requirePermission } from '../../../../../lib/server/api';
import { getResource } from '../../../../../lib/server/catalog';
import { logActivity } from '../../../../../lib/server/auth';
import { invalidatePublicCache } from '../../../../../lib/server/content';

export const prerender = false;

export const PATCH: APIRoute = handler(async ({ params, request, locals }) => {
  const s = requirePermission(locals, 'catalog.edit');
  const r = getResource(params.resource);
  if (!isObjectId(params.id)) throw new HttpError(404, `${r.label} not found.`);
  // .partial() keeps unknown keys out (no mass assignment) and lets any field be updated on its own.
  let data = (await readPatch(request, r.create, 500_000)) as Record<string, unknown>;
  for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
  const existing = await r.model.findById(params.id).lean() as Record<string, unknown> | null;
  if (!existing) throw new HttpError(404, `${r.label} not found.`);
  if (r.beforeSave) data = await r.beforeSave(data, existing, s.user.name);
  const { $push, ...set } = data as { $push?: unknown } & Record<string, unknown>;
  await r.model.updateOne({ _id: params.id }, { $set: set, ...($push ? { $push } : {}) }, { runValidators: true });
  invalidatePublicCache();
  await logActivity(s.user, `${params.resource}_updated`, { kind: params.resource!, id: params.id, label: String(existing.name ?? existing.title ?? existing.caption ?? '') }, Object.keys(set).join(', '));
  return json({ ok: true });
});

export const DELETE: APIRoute = handler(async ({ params, locals }) => {
  const s = requirePermission(locals, 'catalog.edit');
  const r = getResource(params.resource);
  if (!r.canDelete) throw new HttpError(405, `${r.label}s are archived instead of deleted, so old bookings keep their history.`);
  if (!isObjectId(params.id)) throw new HttpError(404, `${r.label} not found.`);
  const doc = await r.model.findByIdAndDelete(params.id).lean() as Record<string, unknown> | null;
  if (!doc) throw new HttpError(404, `${r.label} not found.`);
  if (r.afterDelete) await r.afterDelete(doc);
  invalidatePublicCache();
  await logActivity(s.user, `${params.resource}_deleted`, { kind: params.resource!, id: params.id, label: String(doc.name ?? doc.title ?? doc.caption ?? doc.alt ?? '') });
  return json({ ok: true });
});
