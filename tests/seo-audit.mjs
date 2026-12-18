// Quick SEO check of the public pages on a running server: BASE=http://127.0.0.1:4321 node tests/seo-audit.mjs
const BASE = process.env.BASE ?? 'http://127.0.0.1:4321';
const SITE = process.env.SITE ?? 'https://zauqetaqreeb.com';
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('  FAIL', msg); } };
const attr = (html, re) => html.match(re)?.[1];

const sm = await (await fetch(`${BASE}/sitemap.xml`)).text();
const paths = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(SITE, '') || '/');
ok(paths.length >= 10, `sitemap lists ${paths.length} pages`);
const titles = new Set();
for (const p of paths) {
  const res = await fetch(`${BASE}${p}`);
  const html = await res.text();
  console.log(`${res.status} ${p}`);
  ok(res.status === 200, `${p} status ${res.status}`);
  const title = attr(html, /<title>([^<]*)<\/title>/)?.replace(/&amp;/g, '&') ?? '';
  const desc = attr(html, /<meta name="description" content="([^"]*)"/) ?? '';
  ok(title.length >= 20 && title.length <= 65, `${p} title length ${title.length}: ${title}`);
  ok(!titles.has(title), `${p} duplicate title`); titles.add(title);
  ok(desc.length >= 70 && desc.length <= 175, `${p} description length ${desc.length}`);
  ok(attr(html, /<link rel="canonical" href="([^"]*)"/) === `${SITE}${p === '/' ? '/' : p}`, `${p} canonical`);
  ok(/<meta name="robots" content="index, follow/.test(html), `${p} robots meta`);
  ok((html.match(/<h1[\s>]/g) ?? []).length === 1, `${p} has ${(html.match(/<h1[\s>]/g) ?? []).length} h1`);
  const og = attr(html, /<meta property="og:image" content="([^"]*)"/) ?? '';
  ok(og.startsWith(SITE), `${p} og:image ${og}`);
  const ogPath = og.replace(SITE, '');
  const ogRes = await fetch(`${BASE}${ogPath}`, { method: 'HEAD' });
  ok(ogRes.ok, `${p} og:image loads (${ogRes.status})`);
  if (ogPath.startsWith('/og/')) ok(/<meta property="og:image:width" content="1200"/.test(html), `${p} og:image size tags`);
  ok(/<meta property="og:title" content="[^"]+"/.test(html) && /<meta name="twitter:image" content="[^"]+"/.test(html), `${p} og:title and twitter:image`);
  if (/^\/packages\/[a-z0-9-]+$/.test(p)) ok(ogPath.startsWith('/og/menus/'), `${p} shares its own menu card (${ogPath})`);
  if (/^\/(services|areas)\/[a-z0-9-]+$/.test(p)) ok(ogPath.startsWith('/og/'), `${p} has its own preview (${ogPath})`);
  const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  const noAlt = imgs.filter((t) => !/\balt[\s=>]/.test(t));
  ok(noAlt.length === 0, `${p} ${noAlt.length} images without alt`);
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch { ok(false, `${p} bad JSON-LD`); }
  }
  ok(/"@type":"FoodEstablishment"/.test(html), `${p} business schema`);
}
for (const p of ['/thank-you', '/admin/login', '/404-not-here']) {
  const res = await fetch(`${BASE}${p}`);
  const html = await res.text();
  ok(/noindex/.test(html) || /noindex/.test(res.headers.get('x-robots-tag') ?? ''), `${p} is noindex`);
}
const robots = await (await fetch(`${BASE}/robots.txt`)).text();
for (const bot of ['GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) ok(robots.includes(`User-agent: ${bot}`), `robots names ${bot}`);
ok(robots.includes(`Sitemap: ${SITE}/sitemap.xml`), 'robots sitemap line');
for (const f of ['/llms.txt', '/llms-full.txt', '/site.webmanifest']) ok((await fetch(`${BASE}${f}`)).ok, `${f} loads`);
console.log(fail ? `\n${fail} SEO checks failed` : `\nAll SEO checks passed on ${paths.length} pages`);
process.exit(fail ? 1 : 0);
