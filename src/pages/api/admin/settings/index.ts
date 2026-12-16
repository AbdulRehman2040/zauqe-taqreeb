import type { APIRoute } from 'astro';
import { handler, json, readJson, requireAdmin, requireOwner } from '../../../../lib/server/api';
import { WebsiteSettings } from '../../../../lib/server/models';
import { configSchema } from '../../../../lib/server/content-schema';
import { defaultConfig, mergeDeep, invalidatePublicCache } from '../../../../lib/server/content';
import { logActivity } from '../../../../lib/server/auth';
import { env, smtpConfigured, cloudinaryConfigured } from '../../../../lib/server/env';

export const prerender = false;

export const GET: APIRoute = handler(async ({ locals }) => {
  requireAdmin(locals);
  const doc = await WebsiteSettings.findOne({ key: 'config' }).lean();
  return json({
    config: mergeDeep(defaultConfig, doc?.published),
    // Only whether each service is set up, never the values themselves.
    services: {
      smtp: smtpConfigured(), smtpUser: env.smtpUser ? env.smtpUser.replace(/^(.{2}).*(@.*)$/, '$1•••$2') : null, smtpHost: env.smtpHost,
      adminNotificationEmail: env.adminNotificationEmail ?? null, cloudinary: cloudinaryConfigured(), cron: !!env.cronSecret, siteUrl: env.siteUrl,
    },
  });
});

export const PUT: APIRoute = handler(async ({ request, locals }) => {
  const s = requireOwner(locals);
  const config = await readJson(request, configSchema);
  await WebsiteSettings.updateOne({ key: 'config' }, { $set: { published: config, updatedBy: s.user.name } }, { upsert: true });
  invalidatePublicCache();
  await logActivity(s.user, 'settings_updated', { kind: 'settings' });
  return json({ ok: true });
});
