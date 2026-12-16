import type { AstroGlobal } from 'astro';
import { getPublicData, type PublicData } from './content';
import { connectDB, dbConfigured } from './db';
import { WebsiteSettings } from './models';
import { safeEqual } from './security';

export type PageData = PublicData & { preview: boolean };

/** Loads site content for a public page. `?preview=<token>` shows unpublished draft content to admins. */
export async function loadPage(Astro: AstroGlobal): Promise<PageData> {
  const token = Astro.url.searchParams.get('preview');
  if (token && dbConfigured()) {
    try {
      await connectDB();
      const s = await WebsiteSettings.findOne({ key: 'site' }).select('previewToken').lean();
      if (s?.previewToken && safeEqual(token, s.previewToken)) {
        Astro.response.headers.set('Cache-Control', 'no-store');
        Astro.response.headers.set('X-Robots-Tag', 'noindex');
        return { ...(await getPublicData({ preview: true })), preview: true };
      }
    } catch { /* fall through to published content */ }
  }
  Astro.response.headers.set('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=600');
  return { ...(await getPublicData()), preview: false };
}
