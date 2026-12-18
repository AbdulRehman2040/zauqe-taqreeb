// Usage: node scripts/make-share-images.mjs
// Makes the 1200 x 630 link-preview picture (Open Graph) for every menu card in public/menus,
// so a shared package link shows that package's own menu card on WhatsApp, Facebook and others.
// Output: public/og/menus/<card name>.jpg. Run it again after adding a new card to public/menus.
// Cards uploaded to Cloudinary from the admin panel need nothing: they are padded to 1200 x 630 on the fly.
import { readdir, readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { launch } from '../tests/browser.mjs';

const root = path.resolve('.');
const menusDir = path.join(root, 'public/menus');
const outDir = path.join(root, 'public/og/menus');
await mkdir(outDir, { recursive: true });

// Package names and details from the seed data, matched by card file.
const src = await readFile(path.join(root, 'src/data/packages.ts'), 'utf8');
const known = new Map();
for (const m of src.matchAll(/number: '(\d+)', name: '([^']+)', pricePerHead: (\d+), minGuests: (\d+)[\s\S]*?menuCard: '\/menus\/([a-z0-9-]+)\.jpg'/g)) {
  known.set(m[5], { number: m[1], name: m[2], price: Number(m[3]), minGuests: Number(m[4]) });
}

// Pictures and fonts go in as data URLs, because a page set from a string cannot read local files.
const dataUrl = async (file, type) => `data:${type};base64,${(await readFile(file)).toString('base64')}`;
const fontCinzel = await dataUrl(path.join(root, 'node_modules/@fontsource-variable/cinzel/files/cinzel-latin-wght-normal.woff2'), 'font/woff2');
const fontManrope = await dataUrl(path.join(root, 'node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2'), 'font/woff2');
const fmt = (n) => `Rs. ${n.toLocaleString('en-US')}`;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
const crest = await dataUrl(path.join(root, 'public/brand/logo-crest-512.png'), 'image/png');

for (const file of (await readdir(menusDir)).filter((f) => /^menu-[a-z0-9-]+\.jpg$/.test(f))) {
  const base = file.replace(/\.jpg$/, '');
  const fromName = base.match(/^menu-([a-z]+)-(\d+)$/);
  const info = known.get(base) ?? { number: '', name: fromName ? fromName[1][0].toUpperCase() + fromName[1].slice(1) : 'Catering', price: fromName ? Number(fromName[2]) : 0, minGuests: 0 };
  const card = await dataUrl(path.join(menusDir, file), 'image/jpeg');
  await page.setContent(`<!doctype html><html><head><style>
    @font-face { font-family: Cinzel; src: url('${fontCinzel}') format('woff2'); font-weight: 400 900; }
    @font-face { font-family: Manrope; src: url('${fontManrope}') format('woff2'); font-weight: 200 800; }
    * { margin: 0; box-sizing: border-box; }
    body { width: 1200px; height: 630px; overflow: hidden; font-family: Manrope, sans-serif; color: #faf7f0;
      background: radial-gradient(120% 90% at 0% 0%, #2a2216 0%, #0d0c0a 55%) , #0d0c0a; position: relative; }
    .frame { position: absolute; inset: 22px; border: 1.5px solid rgba(212,161,42,.55); border-radius: 18px; }
    .left { position: absolute; left: 70px; top: 64px; width: 600px; }
    .brand { display: flex; align-items: center; gap: 16px; }
    .brand img { width: 74px; height: 74px; }
    .brand p { font-family: Cinzel; font-size: 30px; font-weight: 600; letter-spacing: .02em; color: #f2cc5b; }
    .brand span { display: block; font-family: Manrope; font-size: 15px; letter-spacing: .28em; text-transform: uppercase; color: rgba(250,247,240,.6); margin-top: 4px; }
    .eyebrow { margin-top: 58px; font-size: 18px; font-weight: 700; letter-spacing: .3em; text-transform: uppercase; color: #d4a12a; }
    h1 { margin-top: 10px; font-family: Cinzel; font-weight: 600; font-size: 74px; line-height: 1; }
    .price { margin-top: 30px; display: inline-flex; align-items: baseline; gap: 12px; padding: 14px 24px; border: 1.5px solid rgba(242,204,91,.6); border-radius: 14px; }
    .price b { font-family: Cinzel; font-size: 46px; color: #f2cc5b; font-weight: 700; }
    .price i { font-style: normal; font-size: 20px; color: rgba(250,247,240,.75); }
    .meta { margin-top: 22px; font-size: 21px; color: rgba(250,247,240,.72); }
    .site { position: absolute; left: 70px; bottom: 58px; font-size: 19px; font-weight: 600; letter-spacing: .04em; color: rgba(242,204,91,.85); }
    .card { position: absolute; right: 64px; top: 40px; height: 550px; width: 413px; border-radius: 16px; object-fit: cover;
      box-shadow: 0 30px 60px -20px rgba(0,0,0,.9), 0 0 0 1.5px rgba(212,161,42,.5); }
  </style></head><body>
    <div class="frame"></div>
    <div class="left">
      <div class="brand"><img src="${crest}" alt=""><p>Zauq-e-Taqreeb<span>Catering · Karachi</span></p></div>
      <p class="eyebrow">${info.number ? `Package ${esc(info.number)}` : 'Catering package'}</p>
      <h1>${esc(info.name)}</h1>
      ${info.price ? `<p class="price"><b>${fmt(info.price)}</b><i>per guest</i></p>` : ''}
      ${info.minGuests ? `<p class="meta">Minimum ${info.minGuests} guests · Weddings, valimas and dawats</p>` : ''}
    </div>
    <p class="site">zauqetaqreeb.com</p>
    <img class="card" src="${card}" alt="">
  </body></html>`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot({ type: 'png' });
  await sharp(png).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(outDir, `${base}.jpg`));
  console.log('share image', base, info.name);
}
await browser.close();
