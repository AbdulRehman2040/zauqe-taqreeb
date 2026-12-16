/**
 * Seeds packages, menu categories, dishes, services and default website content.
 *   npm run seed            → adds anything missing, never overwrites your edits
 *   npm run seed -- --reset-catalogue → resets packages, categories, dishes and services to the built-in defaults
 */
import './_env';
import mongoose from 'mongoose';
import { connectDB } from '../src/lib/server/db';
import * as M from '../src/lib/server/models';
import { defaultPackages } from '../src/data/packages';
import { defaultCategories, defaultDishes } from '../src/data/dishes';
import { defaultServices } from '../src/data/services';
import { defaultSiteContent, defaultConfig } from '../src/lib/server/content';

const reset = process.argv.includes('--reset-catalogue');

async function upsertAll<T extends { slug: string }>(model: mongoose.Model<any>, rows: T[], label: string, map: (r: T) => Record<string, unknown> = (r) => ({ ...r })) {
  let added = 0, updated = 0;
  for (const row of rows) {
    const doc = map(row);
    if (reset) {
      const r = await model.updateOne({ slug: row.slug }, { $set: doc }, { upsert: true });
      if (r.upsertedCount) added++; else updated++;
    } else {
      const r = await model.updateOne({ slug: row.slug }, { $setOnInsert: doc }, { upsert: true });
      if (r.upsertedCount) added++;
    }
  }
  console.log(`  ${label}: ${added} added${reset ? `, ${updated} reset` : ''}`);
}

async function main() {
  await connectDB();
  console.log(`Connected to MongoDB database "${mongoose.connection.name}".`);
  console.log('Creating indexes…');
  for (const name of Object.keys(mongoose.models)) await mongoose.models[name].createIndexes();

  console.log('Seeding catalogue…');
  await upsertAll(M.Package, defaultPackages, 'packages', (p) => ({ ...p, published: true, archived: false, priceHistory: [{ price: p.pricePerHead, by: 'seed' }] }));
  await upsertAll(M.Category, defaultCategories, 'menu categories', (c) => ({ ...c, published: true }));
  await upsertAll(M.Dish, defaultDishes, 'dishes', (d) => ({ ...d, available: true, featured: !!d.featured }));
  await upsertAll(M.Service, defaultServices, 'services', (s) => ({ ...s, published: true }));

  const site = await M.WebsiteSettings.updateOne(
    { key: 'site' },
    { $setOnInsert: { key: 'site', published: defaultSiteContent, draft: defaultSiteContent, publishedAt: new Date(), updatedBy: 'seed' } },
    { upsert: true },
  );
  const cfg = await M.WebsiteSettings.updateOne(
    { key: 'config' },
    { $setOnInsert: { key: 'config', published: defaultConfig, draft: defaultConfig, updatedBy: 'seed' } },
    { upsert: true },
  );
  console.log(`  website content: ${site.upsertedCount ? 'created' : 'kept as is'}; settings: ${cfg.upsertedCount ? 'created' : 'kept as is'}`);
  console.log('  gallery and testimonials are left empty on purpose: add real event photos and real reviews in the admin panel.');

  const admins = await M.Admin.countDocuments();
  if (!admins) console.log('\nNo admin account yet. Create the first one with:  npm run create-admin');
  await mongoose.disconnect();
  console.log('Done.');
}

main().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
