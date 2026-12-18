import type { APIRoute } from 'astro';
import { z } from 'zod';
import { handler, json, readJson, requireAdmin, HttpError } from '../../../../lib/server/api';
import { can } from '../../../../lib/shared/roles';
import { signUpload } from '../../../../lib/server/cloudinary';
import { rateLimit } from '../../../../lib/server/security';

export const prerender = false;
const schema = z.object({ folder: z.enum(['gallery', 'packages', 'dishes', 'services', 'site']) });

/** Signs a direct browser-to-Cloudinary upload. The API secret stays on the server. */
export const POST: APIRoute = handler(async ({ request, locals }) => {
  const s = requireAdmin(locals);
  const { folder } = await readJson(request, schema);
  if (!can(s.user.role, folder === 'site' ? 'content.edit' : 'catalog.edit')) throw new HttpError(403, 'Your account cannot upload images here. Ask the owner if you need it.');
  if (!(await rateLimit(`upload:${s.user.id}`, 200, 3600)).ok) throw new HttpError(429, 'Too many uploads. Wait a while and try again.');
  const signed = signUpload(folder);
  if (!signed) throw new HttpError(503, 'Image uploads need Cloudinary. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET, or paste an image address instead.');
  return json(signed);
});
