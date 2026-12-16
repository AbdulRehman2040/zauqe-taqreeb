// Generic create/update/delete for the website catalogue (packages, dishes, services, gallery…).
import { z } from 'zod';
import type { Model } from 'mongoose';
import { Package, Category, Dish, Service, GalleryImage, Testimonial } from './models';
import { GALLERY_CATEGORIES } from '../shared/constants';
import { deleteAsset, verifyAsset } from './cloudinary';
import { cloudinaryConfigured } from './env';
import { HttpError } from './api';

export const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 80);

/** An image is a site path (/images/…) or an https address. */
export const imageRef = z.string().trim().max(600).refine(
  (v) => v === '' || (/^\/(?!\/)[\w\-./]+$/.test(v)) || /^https:\/\/[^\s"'<>]+$/.test(v),
  'Use an https:// image address or upload an image.',
);
const text = (max: number) => z.string().trim().max(max);
const lines = (maxItems: number, max = 120) => z.array(z.string().trim().min(1).max(max)).max(maxItems);
const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens.').max(80);

interface Resource {
  model: Model<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  label: string;
  create: z.ZodObject;
  sort: Record<string, 1 | -1>;
  slugFrom?: string;
  canDelete: boolean;
  search?: string[];
  beforeSave?: (data: Record<string, unknown>, existing: Record<string, unknown> | null, by: string) => Promise<Record<string, unknown>>;
  afterDelete?: (doc: Record<string, unknown>) => Promise<void>;
}

const packageSchema = z.object({
  name: text(80).min(2), slug: slug.optional(), number: text(10).optional(),
  pricePerHead: z.coerce.number().int().min(0).max(100000), minGuests: z.coerce.number().int().min(1).max(20000).default(200),
  items: lines(40).default([]), highlights: lines(6).default([]), summary: text(400).optional(), description: text(3000).optional(),
  image: imageRef.optional(), menuCard: imageRef.optional(), featured: z.boolean().default(false), published: z.boolean().default(true),
  archived: z.boolean().default(false), order: z.coerce.number().int().min(0).max(10000).optional(),
});

const gallerySchema = z.object({
  url: imageRef.refine((v) => v !== '', 'Add an image.'), publicId: text(300).optional(),
  caption: text(300).optional(), alt: text(300).min(3, 'Describe the photo for screen readers and Google.'),
  category: z.enum(GALLERY_CATEGORIES).default('Food Presentation'), featured: z.boolean().default(false), published: z.boolean().default(true),
  order: z.coerce.number().int().min(0).max(100000).optional(),
});

export const RESOURCES: Record<string, Resource> = {
  packages: {
    model: Package, label: 'Package', create: packageSchema, sort: { order: 1 }, slugFrom: 'name', canDelete: false, search: ['name', 'slug'],
    async beforeSave(d, existing, by) {
      if (existing && d.pricePerHead !== undefined && d.pricePerHead !== existing.pricePerHead) {
        return { ...d, $push: { priceHistory: { price: existing.pricePerHead, changedAt: new Date(), by } } };
      }
      return d;
    },
  },
  categories: {
    model: Category, label: 'Category', sort: { order: 1 }, slugFrom: 'name', canDelete: true,
    create: z.object({ name: text(60).min(2), slug: slug.optional(), order: z.coerce.number().int().min(0).max(1000).optional(), published: z.boolean().default(true) }),
  },
  dishes: {
    model: Dish, label: 'Dish', sort: { category: 1, order: 1, name: 1 }, slugFrom: 'name', canDelete: true, search: ['name', 'description'],
    create: z.object({
      name: text(80).min(2), slug: slug.optional(), description: text(300).optional(), category: slug,
      image: imageRef.optional(), pricePerPerson: z.coerce.number().min(0).max(100000).nullable().optional(),
      available: z.boolean().default(true), featured: z.boolean().default(false), order: z.coerce.number().int().min(0).max(10000).optional(),
    }),
  },
  services: {
    model: Service, label: 'Service', sort: { order: 1 }, slugFrom: 'title', canDelete: true,
    create: z.object({ title: text(80).min(2), slug: slug.optional(), summary: text(300).optional(), body: text(3000).optional(), image: imageRef.optional(), order: z.coerce.number().int().min(0).max(1000).optional(), published: z.boolean().default(true) }),
  },
  gallery: {
    model: GalleryImage, label: 'Photo', create: gallerySchema, sort: { order: 1, createdAt: -1 }, canDelete: true, search: ['caption', 'alt'],
    async beforeSave(d, existing) {
      // Uploaded photos are checked against our Cloudinary account so nobody can register someone else's asset.
      if (d.publicId && d.publicId !== existing?.publicId) {
        if (!cloudinaryConfigured()) throw new HttpError(422, 'Cloudinary is not configured. Paste an image address instead.');
        const asset = await verifyAsset(String(d.publicId));
        if (!asset) throw new HttpError(422, 'The uploaded image could not be verified. Upload it again.');
        return { ...d, url: asset.url, width: asset.width, height: asset.height, bytes: asset.bytes, format: asset.format };
      }
      if (d.url && d.url !== existing?.url && !d.publicId) return { ...d, publicId: undefined };
      return d;
    },
    async afterDelete(doc) { await deleteAsset(doc.publicId as string | undefined); },
  },
  testimonials: {
    model: Testimonial, label: 'Testimonial', sort: { order: 1, createdAt: -1 }, canDelete: true,
    create: z.object({
      name: text(80).min(2), eventType: text(60).optional(), text: text(1500).min(10), rating: z.coerce.number().int().min(1).max(5).nullable().optional(),
      eventDate: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional().transform((v) => (v ? new Date(`${v}T12:00:00+05:00`) : undefined)),
      published: z.boolean().default(false), order: z.coerce.number().int().min(0).max(10000).optional(),
    }),
  },
};

export function getResource(name: string | undefined): Resource {
  const r = name ? RESOURCES[name] : undefined;
  if (!r) throw new HttpError(404, 'Unknown section.');
  return r;
}
