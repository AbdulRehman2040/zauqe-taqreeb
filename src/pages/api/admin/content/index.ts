import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, HttpError, requirePermission } from '../../../../lib/server/api';
import { WebsiteSettings } from '../../../../lib/server/models';
import { contentSchema } from '../../../../lib/server/content-schema';
import { defaultSiteContent, mergeDeep, invalidatePublicCache, upgradeSeo } from '../../../../lib/server/content';
import { logActivity } from '../../../../lib/server/auth';
import { randomToken } from '../../../../lib/server/security';

export const prerender = false;

async function getDoc() {
  return (await WebsiteSettings.findOne({ key: 'site' })) ?? (await WebsiteSettings.create({ key: 'site', published: defaultSiteContent, draft: defaultSiteContent }));
}

export const GET: APIRoute = handler(async ({ locals }) => {
  requirePermission(locals, 'content.edit');
  const doc = await getDoc();
  const published = upgradeSeo(mergeDeep(defaultSiteContent, doc.published));
  const draft = upgradeSeo(mergeDeep(defaultSiteContent, doc.draft && Object.keys(doc.draft).length ? doc.draft : doc.published));
  return json({ draft, published, hasUnpublished: JSON.stringify(draft) !== JSON.stringify(published), publishedAt: doc.publishedAt, updatedBy: doc.updatedBy, previewToken: doc.previewToken ?? null });
});

/** Saves a draft. The public site does not change until it is published. */
export const PUT: APIRoute = handler(async ({ request, locals }) => {
  const s = requirePermission(locals, 'content.edit');
  const draft = await readJson(request, contentSchema, 300_000);
  const doc = await getDoc();
  doc.draft = draft;
  doc.updatedBy = s.user.name;
  if (!doc.previewToken) doc.previewToken = randomToken(18);
  doc.markModified('draft');
  await doc.save();
  await logActivity(s.user, 'content_draft_saved', { kind: 'content' });
  return json({ ok: true, previewToken: doc.previewToken });
});

const action = z.object({ action: z.enum(['publish', 'discard', 'rotate-preview']) });

export const POST: APIRoute = handler(async ({ request, locals }) => {
  const s = requirePermission(locals, 'content.edit');
  const { action: a } = await readJson(request, action);
  const doc = await getDoc();
  if (a === 'publish') {
    const parsed = contentSchema.safeParse(mergeDeep(defaultSiteContent, doc.draft));
    if (!parsed.success) throw new HttpError(422, 'The draft has fields that need attention. Open it, fix them and save again.');
    doc.published = parsed.data;
    doc.publishedAt = new Date();
    doc.updatedBy = s.user.name;
    doc.markModified('published');
    invalidatePublicCache();
  } else if (a === 'discard') {
    doc.draft = doc.published;
    doc.markModified('draft');
  } else doc.previewToken = randomToken(18);
  await doc.save();
  await logActivity(s.user, `content_${a.replace('-', '_')}`, { kind: 'content' });
  return json({ ok: true, previewToken: doc.previewToken });
});
