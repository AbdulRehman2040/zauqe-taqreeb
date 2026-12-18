// Usage: node scripts/make-page-images.mjs
// Makes the 1200 x 630 link-preview pictures (Open Graph) for the service pages and the Karachi
// area pages: public/og/services/<slug>.jpg, public/og/areas/<slug>.jpg and public/og/areas/index.jpg.
// Run it again after changing a service or area name in src/data/services.ts or src/data/areas.ts.
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { launch } from '../tests/browser.mjs';

const root = path.resolve('.');
const dataUrl = async (file, type) => `data:${type};base64,${(await readFile(file)).toString('base64')}`;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const photo = (webp) => path.join(root, 'public', webp.replace(/-1200\.webp$/, '-1200.jpg'));

const svcSrc = await readFile(path.join(root, 'src/data/services.ts'), 'utf8');
const services = [...svcSrc.matchAll(/slug: '([a-z0-9-]+)', title: '([^']+)', image: img\('([a-z0-9-]+)'\)/g)]
  .map((m) => ({ slug: m[1], title: m[2], image: `/images/stock/${m[3]}-1200.webp` }));
const areaSrc = await readFile(path.join(root, 'src/data/areas.ts'), 'utf8');
const areas = [...areaSrc.matchAll(/slug: '([a-z0-9-]+)', name: '([^']+)'[\s\S]*?image: img\('([a-z0-9-]+)'\)/g)]
  .map((m) => ({ slug: m[1], name: m[2], image: `/images/stock/${m[3]}-1200.webp` }));
const pkgSrc = await readFile(path.join(root, 'src/data/packages.ts'), 'utf8');
const prices = [...pkgSrc.matchAll(/pricePerHead: (\d+)/g)].map((m) => Number(m[1]));
const from = `Rs. ${Math.min(...prices).toLocaleString('en-US')}`;

const fontCinzel = await dataUrl(path.join(root, 'node_modules/@fontsource-variable/cinzel/files/cinzel-latin-wght-normal.woff2'), 'font/woff2');
const fontManrope = await dataUrl(path.join(root, 'node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2'), 'font/woff2');
const crest = await dataUrl(path.join(root, 'public/brand/logo-crest-512.png'), 'image/png');

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });

async function render(out, { eyebrow, title, line, image }) {
  const bg = await dataUrl(photo(image), 'image/jpeg');
  await page.setContent(`<!doctype html><html><head><style>
    @font-face { font-family: Cinzel; src: url('${fontCinzel}') format('woff2'); font-weight: 400 900; }
    @font-face { font-family: Manrope; src: url('${fontManrope}') format('woff2'); font-weight: 200 800; }
    * { margin: 0; box-sizing: border-box; }
    body { width: 1200px; height: 630px; overflow: hidden; font-family: Manrope, sans-serif; color: #faf7f0; background: #0d0c0a; position: relative; }
    .photo { position: absolute; right: 0; top: 0; width: 640px; height: 630px; object-fit: cover; }
    .shade { position: absolute; inset: 0; background: linear-gradient(90deg, #0d0c0a 0%, #0d0c0a 46%, rgba(13,12,10,.75) 60%, rgba(13,12,10,.1) 100%); }
    .frame { position: absolute; inset: 22px; border: 1.5px solid rgba(212,161,42,.55); border-radius: 18px; }
    .left { position: absolute; left: 70px; top: 64px; width: 650px; }
    .brand { display: flex; align-items: center; gap: 16px; }
    .brand img { width: 74px; height: 74px; }
    .brand p { font-family: Cinzel; font-size: 30px; font-weight: 600; color: #f2cc5b; }
    .brand span { display: block; font-family: Manrope; font-size: 15px; letter-spacing: .28em; text-transform: uppercase; color: rgba(250,247,240,.6); margin-top: 4px; }
    .eyebrow { margin-top: 60px; font-size: 18px; font-weight: 700; letter-spacing: .3em; text-transform: uppercase; color: #d4a12a; }
    h1 { margin-top: 14px; font-family: Cinzel; font-weight: 600; font-size: ${title.length > 22 ? 56 : 66}px; line-height: 1.05; }
    .line { margin-top: 26px; display: inline-block; padding: 12px 22px; border: 1.5px solid rgba(242,204,91,.6); border-radius: 14px; font-size: 22px; font-weight: 600; color: #f2cc5b; }
    .site { position: absolute; left: 70px; bottom: 58px; font-size: 19px; font-weight: 600; letter-spacing: .04em; color: rgba(242,204,91,.85); }
  </style></head><body>
    <img class="photo" src="${bg}" alt=""><div class="shade"></div><div class="frame"></div>
    <div class="left">
      <div class="brand"><img src="${crest}" alt=""><p>Zauq-e-Taqreeb<span>Catering · Karachi</span></p></div>
      <p class="eyebrow">${esc(eyebrow)}</p>
      <h1>${esc(title)}</h1>
      <p class="line">${esc(line)}</p>
    </div>
    <p class="site">zauqetaqreeb.com</p>
  </body></html>`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await mkdir(path.dirname(out), { recursive: true });
  await sharp(await page.screenshot({ type: 'png' })).jpeg({ quality: 82, mozjpeg: true }).toFile(out);
  console.log('page image', path.relative(root, out));
}

for (const s of services) {
  await render(path.join(root, 'public/og/services', `${s.slug}.jpg`), { eyebrow: 'Catering services', title: `${s.title} in Karachi`, line: `Packages from ${from} per guest`, image: s.image });
}
for (const a of areas) {
  await render(path.join(root, 'public/og/areas', `${a.slug}.jpg`), { eyebrow: 'Areas we serve', title: `Catering in ${a.name}`, line: `Weddings, valimas and dawats · from ${from}`, image: a.image });
}
await render(path.join(root, 'public/og/areas/index.jpg'), { eyebrow: 'Areas we serve', title: 'Catering across Karachi', line: `DHA · Clifton · Gulshan · Johar and more`, image: '/images/stock/buffet-food-1200.webp' });
await browser.close();
