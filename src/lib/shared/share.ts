// What a shared package link shows: its own menu card picture (1200 x 630), title and price.
import { formatPKR } from './format';

interface SharePkg { slug: string; name: string; pricePerHead: number; minGuests: number; menuCard?: string | null; image: string }

/** The link-preview picture for a package, and whether it is our own 1200 x 630 size. */
export function packageShareImage(p: SharePkg): { src: string; sized: boolean } {
  const card = p.menuCard ?? '';
  // Our own cards have a ready-made preview in /og/menus (made by scripts/make-share-images.mjs).
  const own = card.match(/^\/menus\/(menu-[a-z0-9-]+)\.jpg$/);
  if (own) return { src: `/og/menus/${own[1]}.jpg`, sized: true };
  // A card uploaded to Cloudinary is padded to 1200 x 630 on black by Cloudinary itself.
  if (card.includes('res.cloudinary.com') && card.includes('/upload/')) {
    return { src: card.replace('/upload/', '/upload/c_pad,w_1200,h_630,b_rgb:0d0c0a,f_jpg,q_auto/'), sized: true };
  }
  return { src: p.image.replace(/-1200\.webp$/, '-1200.jpg'), sized: false };
}

/** The short message that goes with a shared package link. */
export function packageShareText(p: SharePkg, businessName: string) {
  return `${p.name} catering package by ${businessName}: ${formatPKR(p.pricePerHead)} per guest, minimum ${p.minGuests} guests. See the full menu:`;
}

export function packageSharePath(slug: string) {
  return `/packages/${slug}`;
}

/** The data-* attributes that make a button open the share sheet for this package. */
export function packageShareAttrs(p: SharePkg, businessName: string, thumb: string, card: string): Record<string, string> {
  return {
    'data-share': '',
    'data-share-url': packageSharePath(p.slug),
    'data-share-title': `${p.name} package · ${businessName}`,
    'data-share-name': `${p.name} · ${formatPKR(p.pricePerHead)} per guest`,
    'data-share-text': packageShareText(p, businessName),
    'data-share-thumb': thumb,
    'data-share-card': card,
    'data-package': p.slug,
  };
}

// Ready-made 1200 x 630 previews for the service and area pages (made by scripts/make-page-images.mjs).
const SERVICE_PREVIEWS = ['wedding-catering', 'valima-catering', 'birthday-parties', 'corporate-catering', 'private-gatherings', 'event-planning'];

/** The link-preview picture for a service page. A service added later falls back to its own photo. */
export function serviceShareImage(slug: string, image: string): { src: string; sized: boolean } {
  if (SERVICE_PREVIEWS.includes(slug)) return { src: `/og/services/${slug}.jpg`, sized: true };
  if (image.includes('res.cloudinary.com') && image.includes('/upload/')) {
    return { src: image.replace('/upload/', '/upload/c_fill,g_auto,w_1200,h_630,f_jpg,q_auto/'), sized: true };
  }
  return { src: image.replace(/-1200\.webp$/, '-1200.jpg'), sized: false };
}

export function areaShareImage(slug: string): { src: string; sized: boolean } {
  return { src: `/og/areas/${slug}.jpg`, sized: true };
}
