import type { APIRoute } from 'astro';
import { getPublicData } from '../lib/server/content';

export const GET: APIRoute = async ({ site, url }) => {
  const origin = (site?.toString() ?? url.origin).replace(/\/$/, '');
  const data = await getPublicData();
  const pages = ['/', '/packages', '/custom-menu', '/services', '/about', '/quote', '/contact', '/privacy'];
  if (data.gallery.length) pages.push('/gallery');
  for (const p of data.packages) pages.push(`/packages/${p.slug}`);
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
    .map((p) => `  <url><loc>${origin}${p === '/' ? '/' : p}</loc></url>`)
    .join('\n')}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=3600' } });
};
