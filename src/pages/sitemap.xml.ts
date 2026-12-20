import type { APIRoute } from 'astro';
import { getPublicData } from '../lib/server/content';
import { menuCardFull, optimizedUrl } from '../lib/shared/images';
import { areas } from '../data/areas';

interface Entry { path: string; priority: string; changefreq: string; images: { loc: string; title?: string }[] }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export const GET: APIRoute = async ({ site, url }) => {
  const origin = (site?.toString() ?? url.origin).replace(/\/$/, '');
  const abs = (u: string) => (/^https?:\/\//.test(u) ? u : `${origin}${u.startsWith('/') ? '' : '/'}${u}`);
  const big = (u: string) => optimizedUrl(u.replace(/-(640|1200)\.webp$/, '-1600.webp'), 1600);
  const data = await getPublicData();
  const c = data.content;

  const entries: Entry[] = [
    {
      path: '/', priority: '1.0', changefreq: 'weekly',
      images: [{ loc: big(c.hero.image), title: c.hero.imageAlt }, ...data.dishes.filter((d) => d.featured).slice(0, 8).map((d) => ({ loc: d.image, title: d.name }))],
    },
    { path: '/packages', priority: '0.9', changefreq: 'weekly', images: data.packages.filter((p) => p.menuCard).map((p) => ({ loc: menuCardFull(p.menuCard), title: `${p.name} package menu card` })) },
    ...data.packages.map((p) => ({
      path: `/packages/${p.slug}`, priority: '0.8', changefreq: 'monthly',
      images: [{ loc: p.image, title: `${p.name} catering package` }, ...(p.menuCard ? [{ loc: menuCardFull(p.menuCard), title: `${p.name} package menu card` }] : [])],
    })),
    { path: '/custom-menu', priority: '0.8', changefreq: 'monthly', images: [{ loc: big(c.home.menuTeaserImage), title: 'Custom catering menu' }] },
    { path: '/services', priority: '0.8', changefreq: 'monthly', images: data.services.filter((s) => s.image).map((s) => ({ loc: s.image, title: s.title })) },
    ...data.services.map((s) => ({ path: `/services/${s.slug}`, priority: '0.8', changefreq: 'monthly', images: s.image ? [{ loc: s.image, title: s.title }] : [] })),
    { path: '/areas', priority: '0.7', changefreq: 'monthly', images: [] },
    ...areas.map((a) => ({ path: `/areas/${a.slug}`, priority: '0.7', changefreq: 'monthly', images: [{ loc: a.image, title: `Catering in ${a.name}, Karachi` }] })),
    { path: '/quote', priority: '0.7', changefreq: 'monthly', images: [] },
    { path: '/about', priority: '0.6', changefreq: 'monthly', images: [{ loc: c.about.image, title: c.about.imageAlt }, ...c.about.collage.filter((x) => x.image).map((x) => ({ loc: x.image, title: x.alt }))] },
    { path: '/contact', priority: '0.6', changefreq: 'yearly', images: [] },
    { path: '/reviews', priority: '0.6', changefreq: 'monthly', images: [] },
    { path: '/privacy', priority: '0.2', changefreq: 'yearly', images: [] },
  ];
  if (data.gallery.length || c.business.social.tiktok) {
    entries.splice(entries.length - 2, 0, { path: '/gallery', priority: '0.6', changefreq: 'weekly', images: data.gallery.slice(0, 50).map((g) => ({ loc: optimizedUrl(g.url, 1600), title: g.alt })) });
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries
  .map((e) => {
    const seen = new Set<string>();
    const imgs = e.images
      .filter((i) => i.loc && !seen.has(i.loc) && seen.add(i.loc))
      .map((i) => `    <image:image><image:loc>${esc(abs(i.loc))}</image:loc></image:image>`)
      .join('\n');
    return `  <url>\n    <loc>${esc(`${origin}${e.path}`)}</loc>\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>${imgs ? `\n${imgs}` : ''}\n  </url>`;
  })
  .join('\n')}
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=3600' } });
};
