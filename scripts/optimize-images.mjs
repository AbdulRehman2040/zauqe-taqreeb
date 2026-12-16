// Usage: node scripts/optimize-images.mjs <rawStockDir> <brandAssetsDir>
// Converts licensed stock photos and the client's own brand assets into web-ready files.
import sharp from 'sharp';
import { readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';

const [stockDir, brandDir] = process.argv.slice(2);
const out = path.resolve('public');

if (stockDir) {
  await mkdir(path.join(out, 'images/stock'), { recursive: true });
  for (const f of (await readdir(stockDir)).filter((f) => f.endsWith('.png'))) {
    const slug = f.replace(/\.png$/, '');
    const src = sharp(path.join(stockDir, f));
    for (const w of [640, 1200, 1600]) {
      await src.clone().resize({ width: w, withoutEnlargement: false }).webp({ quality: 74, effort: 5 })
        .toFile(path.join(out, 'images/stock', `${slug}-${w}.webp`));
    }
    await src.clone().resize({ width: 1200 }).jpeg({ quality: 78, mozjpeg: true })
      .toFile(path.join(out, 'images/stock', `${slug}-1200.jpg`));
    console.log('stock', slug);
  }
}

if (brandDir) {
  await mkdir(path.join(out, 'brand'), { recursive: true });
  await mkdir(path.join(out, 'menus'), { recursive: true });
  const logo = sharp(path.join(brandDir, 'logo-crest.png'));
  for (const s of [96, 192, 320, 512]) {
    await logo.clone().resize(s, s).webp({ quality: 88 }).toFile(path.join(out, 'brand', `logo-crest-${s}.webp`));
  }
  await logo.clone().resize(512, 512).png({ compressionLevel: 9 }).toFile(path.join(out, 'brand', 'logo-crest-512.png'));
  await logo.clone().resize(180, 180).png().toFile(path.join(out, 'apple-touch-icon.png'));
  await logo.clone().resize(64, 64).png().toFile(path.join(out, 'favicon.png'));
  await logo.clone().resize(1200, 630, { fit: 'contain', background: '#0b0b0b' }).jpeg({ quality: 82 })
    .toFile(path.join(out, 'brand', 'og-default.jpg'));
  for (const f of (await readdir(brandDir)).filter((f) => f.startsWith('menu-'))) {
    const img = sharp(path.join(brandDir, f));
    await img.clone().jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(out, 'menus', f));
    await img.clone().resize({ width: 640 }).webp({ quality: 78 }).toFile(path.join(out, 'menus', f.replace('.jpg', '-640.webp')));
    console.log('menu', f);
  }
}
