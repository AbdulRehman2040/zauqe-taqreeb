import { connectDB, dbConfigured } from './db';
import { WebsiteSettings, Package, Dish, Category, Service, GalleryImage, Testimonial } from './models';
import { defaultBusiness } from '../../data/business';
import { defaultPackages } from '../../data/packages';
import { defaultDishes, defaultCategories } from '../../data/dishes';
import { defaultServices } from '../../data/services';
import { defaultFaqs } from '../../data/faq';

const img = (s: string, w = 1600) => `/images/stock/${s}-${w}.webp`;

export const defaultSiteContent = {
  business: defaultBusiness,
  hero: {
    eyebrow: 'Pakistani catering · Karachi',
    heading: 'Exceptional Catering for Your Special Occasions',
    subheading: 'From intimate gatherings to grand weddings, discover authentic Pakistani flavours and thoughtfully planned menus for your celebrations across Karachi.',
    priceNote: 'Packages starting from Rs. 650 per person',
    image: img('hero-buffet'),
    imageAlt: 'A long wedding buffet of chicken tikka, karahi, biryani and naan under chandeliers',
    dishImage: '/images/stock/hero-dish-1200.webp',
    dishImageAlt: 'A plate of Karachi-style chicken biryani with a lemon wedge and green chilli',
  },
  home: {
    features: [
      { title: 'Six set menus', text: 'Every package shows its price per guest and the full dish list.' },
      { title: 'Build your own menu', text: 'Choose dishes course by course and we will price your menu.' },
      { title: 'Mehndi to valima', text: 'Weddings, birthdays, office events and family dawats.' },
      { title: 'Across Karachi', text: 'Marquees, banquet halls, homes and offices throughout the city.' },
    ],
    packagesHeading: 'Menus priced per guest, with nothing hidden',
    packagesIntro: 'Six set menus, each with its full dish list, price per head and minimum booking. Change anything you like when you ask for a quote.',
    servicesHeading: 'Catering for every kind of celebration',
    servicesIntro: 'Weddings and valimas, birthdays, office events and family dawats across Karachi.',
    dishesHeading: 'From the deg and the grill',
    dishesIntro: 'A few of the dishes guests ask for most. Every one of them can go on your menu.',
    menuTeaserHeading: 'Your Event, Your Menu',
    menuTeaserText: 'Pick your starters, rice, curries, BBQ, breads and desserts dish by dish. We will price the menu you build and send you a quotation.',
    menuTeaserImage: img('menu-spread'),
    whyHeading: 'Why families plan with us',
    whyItems: [
      { title: 'Customisable menus', text: 'Start from a package or build your own. Swap dishes and add extras when you ask for a quote.' },
      { title: 'Transparent package pricing', text: 'Every package shows its price per head, full menu and minimum guests up front.' },
      { title: 'Pakistani cuisine', text: 'Biryani, karahi, BBQ, kunna, halwa and chai: the food your guests expect at a Pakistani celebration.' },
      { title: 'Events across Karachi', text: 'We cater at marquees, banquet halls, homes and offices throughout the city.' },
      { title: 'Direct booking assistance', text: 'Talk to Abu Baker or Basit directly on WhatsApp or by phone, from first question to final menu.' },
    ],
    galleryHeading: 'From our events',
    galleryIntro: 'Photos from Zauq-e-Taqreeb events.',
    reviewsHeading: 'What our customers say',
    ctaHeading: "Let's Plan Your Next Celebration",
    ctaText: 'Tell us the date, the guest count and the kind of event. We will come back with availability and a quotation.',
    ctaImage: img('cta-buffet'),
  },
  about: {
    heading: 'About Zauq-e-Taqreeb',
    intro: 'Zauq-e-Taqreeb is a catering and event planning service based in Karachi.',
    body: 'Our name means a taste for celebration. We cook Pakistani food for weddings, valimas, birthdays, corporate events and family gatherings, and we help our customers plan the menu, the quantities and the service for their day.\n\nYou can choose one of our six set packages or build a menu dish by dish. Either way, you speak directly with our team, Abu Baker Zafar and Basit Khatri, who will confirm availability and send you a clear quotation.',
    image: img('food-preparation'),
    imageAlt: 'Karahis cooking over a long bed of charcoal in Karachi',
    collage: [
      { image: img('food-preparation', 1200), alt: 'Karahis cooking over a long bed of charcoal in Karachi' },
      { image: img('dish-chicken-karahi', 1200), alt: 'Chicken karahi with green chillies and ginger over hot coals' },
      { image: img('dish-chicken-turkish-kebab', 1200), alt: 'Chicken Turkish kebabs on skewers over a charcoal grill' },
      { image: img('dish-beef-raseeli-biryani', 1200), alt: 'Beef raseeli biryani in a steel serving dish' },
    ],
  },
  faqs: defaultFaqs.map(({ question, answer }) => ({ question, answer })),
  footer: {
    text: 'Catering and event planning for weddings, valimas, birthdays, corporate events and family gatherings across Karachi.',
  },
  seo: {
    home: { title: 'Catering in Karachi for Weddings & Events | Zauq-e-Taqreeb', description: 'Pakistani catering in Karachi for weddings, valimas, birthdays and corporate events. Six packages from Rs. 650 per head, custom menus and quick quotes on WhatsApp.' },
    packages: { title: 'Catering Packages in Karachi, Per Head Prices | Zauq-e-Taqreeb', description: 'Compare six catering packages from Rs. 650 to Rs. 1,400 per person, with full menus, minimum guests and an instant estimate for your guest count.' },
    customMenu: { title: 'Build a Custom Catering Menu | Zauq-e-Taqreeb Karachi', description: 'Choose your own starters, biryani, karahi, BBQ, breads and desserts, and request a catering quote for your event in Karachi.' },
    services: { title: 'Wedding & Valima Catering Services in Karachi | Zauq-e-Taqreeb', description: 'Wedding, valima, birthday, corporate and private catering across Karachi, plus event planning, with biryani, karahi, BBQ and full buffet service.' },
    gallery: { title: 'Catering Photos and Videos | Zauq-e-Taqreeb Karachi', description: 'Photos and TikTok videos of Zauq-e-Taqreeb food and catering in Karachi: biryani, karahi, BBQ and buffet setups for weddings and events.' },
    about: { title: 'About Us | Zauq-e-Taqreeb Catering Karachi', description: 'Zauq-e-Taqreeb is a Pakistani catering and event planning service in Karachi, run by Abu Baker Zafar and Basit Khatri. Your Vision, Our Expertise.' },
    quote: { title: 'Get a Catering Quote in Karachi | Zauq-e-Taqreeb', description: 'Pick a catering package or build your own menu, add your guest count, and get a written quotation from Zauq-e-Taqreeb, usually the same day on WhatsApp.' },
    contact: { title: 'Contact Us | Zauq-e-Taqreeb Catering Karachi', description: 'Contact Zauq-e-Taqreeb catering in Karachi. Call or WhatsApp Abu Baker Zafar (0323-8234457) or Basit Khatri (0323-3325612), or send a short message.' },
    privacy: { title: 'Privacy Policy | Zauq-e-Taqreeb', description: 'How Zauq-e-Taqreeb collects and uses the information you send with a catering inquiry.' },
  },
};

export type SiteContent = typeof defaultSiteContent;

// Search titles and descriptions that earlier versions saved to the database. A saved value that still
// matches one of these was never edited by the owner, so it is replaced with the current default.
const legacySeo: Record<string, string[]> = {
  'home.title': ['Catering in Karachi | Wedding Catering Packages | Zauq-e-Taqreeb'],
  'home.description': ['Pakistani catering in Karachi for weddings, valimas, birthdays and corporate events. Packages from Rs. 650 per person, custom menus and quick quotes on WhatsApp.'],
  'packages.title': ['Catering Packages in Karachi with Per Head Prices | Zauq-e-Taqreeb'],
  'services.title': ['Wedding, Valima & Corporate Catering in Karachi | Zauq-e-Taqreeb'],
  'services.description': ['Wedding catering, valima catering, birthday party catering, corporate catering and event planning across Karachi.'],
  'gallery.title': ['Gallery | Zauq-e-Taqreeb Catering Karachi'],
  'gallery.description': ['Photos from Zauq-e-Taqreeb catering events in Karachi.'],
  'about.description': ['Zauq-e-Taqreeb is a Pakistani catering and event planning service in Karachi. Your Vision, Our Expertise.'],
};

export function upgradeSeo(content: SiteContent): SiteContent {
  const seo = { ...content.seo } as Record<string, { title: string; description: string }>;
  const defaults = defaultSiteContent.seo as Record<string, { title: string; description: string }>;
  for (const [key, olds] of Object.entries(legacySeo)) {
    const [page, field] = key.split('.') as [string, 'title' | 'description'];
    if (seo[page] && olds.includes(seo[page][field])) seo[page] = { ...seo[page], [field]: defaults[page][field] };
  }
  return { ...content, seo: seo as SiteContent['seo'] };
}

export const defaultConfig = {
  email: {
    recipients: [] as string[], // empty → ADMIN_NOTIFICATION_EMAIL
    sendCustomerConfirmation: true,
    reminderDaysBefore: 2,
  },
  analytics: { ga4Id: '', gtmId: '', metaPixelId: '' },
  site: { quickQuoteEnabled: true, maintenanceNote: '' },
  search: { googleVerification: '', bingVerification: '' },
};
export type SiteConfig = typeof defaultConfig;

/** Deep-merge saved values over defaults so new fields always have a value. */
export function mergeDeep<T>(base: T, over: unknown): T {
  if (over === undefined || over === null) return base;
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return (over as T) ?? base;
  if (typeof over !== 'object' || Array.isArray(over)) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over as Record<string, unknown>)) {
    out[k] = k in out ? mergeDeep(out[k], v) : v;
  }
  return out as T;
}

export interface PublicPackage {
  id: string; slug: string; number: string; name: string; pricePerHead: number; minGuests: number;
  items: string[]; highlights: string[]; summary: string; description?: string; image: string; menuCard?: string;
  featured: boolean; order: number;
}
export interface PublicDish { id: string; slug: string; name: string; description: string; category: string; image: string; pricePerPerson?: number | null; featured: boolean; order: number }
export interface PublicCategory { slug: string; name: string; order: number }
export interface PublicService { slug: string; title: string; summary: string; body: string; image: string; order: number }
export interface PublicGalleryImage { id: string; url: string; alt: string; caption?: string; category: string; featured: boolean; width?: number; height?: number }
export interface PublicTestimonial { id: string; name: string; eventType?: string; text: string; rating?: number }

export interface PublicData {
  content: SiteContent;
  config: SiteConfig;
  packages: PublicPackage[];
  dishes: PublicDish[];
  categories: PublicCategory[];
  services: PublicService[];
  gallery: PublicGalleryImage[];
  testimonials: PublicTestimonial[];
  fromDatabase: boolean;
}

function fallbackData(): PublicData {
  return {
    content: defaultSiteContent,
    config: defaultConfig,
    packages: defaultPackages.map((p) => ({ ...p, id: p.slug })),
    dishes: defaultDishes.map((d) => ({ ...d, id: d.slug, featured: !!d.featured })),
    categories: defaultCategories,
    services: defaultServices,
    gallery: [],
    testimonials: [],
    fromDatabase: false,
  };
}

const CACHE_MS = 20_000;
let cache: { at: number; data: PublicData } | null = null;
export const invalidatePublicCache = () => { cache = null; };

const id = (d: { _id: unknown }) => String(d._id);

export async function getPublicData(opts: { preview?: boolean } = {}): Promise<PublicData> {
  if (!opts.preview && cache && Date.now() - cache.at < CACHE_MS) return cache.data;
  if (!dbConfigured()) return fallbackData();
  try {
    await connectDB();
    const [site, cfg, packages, dishes, categories, services, gallery, testimonials] = await Promise.all([
      WebsiteSettings.findOne({ key: 'site' }).lean(),
      WebsiteSettings.findOne({ key: 'config' }).lean(),
      Package.find({ published: true, archived: false }).sort({ order: 1, pricePerHead: 1 }).lean(),
      Dish.find({ available: true }).sort({ order: 1 }).lean(),
      Category.find({ published: true }).sort({ order: 1 }).lean(),
      Service.find({ published: true }).sort({ order: 1 }).lean(),
      GalleryImage.find({ published: true }).sort({ order: 1, createdAt: -1 }).lean(),
      Testimonial.find({ published: true }).sort({ order: 1, createdAt: -1 }).lean(),
    ]);
    const data: PublicData = {
      content: upgradeSeo(mergeDeep(defaultSiteContent, opts.preview ? site?.draft ?? site?.published : site?.published)),
      config: mergeDeep(defaultConfig, cfg?.published),
      packages: packages.map((p) => ({
        id: id(p), slug: p.slug, number: p.number ?? '', name: p.name, pricePerHead: p.pricePerHead, minGuests: p.minGuests ?? 200,
        items: p.items ?? [], highlights: p.highlights?.length ? p.highlights : (p.items ?? []).slice(0, 3), summary: p.summary ?? '',
        description: p.description ?? '', image: p.image || '/images/stock/hero-feast-1200.webp', menuCard: p.menuCard ?? '',
        featured: !!p.featured, order: p.order ?? 0,
      })),
      dishes: dishes.map((d) => ({
        id: id(d), slug: d.slug, name: d.name, description: d.description ?? '', category: d.category,
        image: d.image || '/images/stock/hero-feast-640.webp', pricePerPerson: d.pricePerPerson ?? null, featured: !!d.featured, order: d.order ?? 0,
      })),
      categories: categories.map((c) => ({ slug: c.slug, name: c.name, order: c.order ?? 0 })),
      services: services.map((s) => ({ slug: s.slug, title: s.title, summary: s.summary ?? '', body: s.body ?? '', image: s.image ?? '', order: s.order ?? 0 })),
      gallery: gallery.map((g) => ({ id: id(g), url: g.url, alt: g.alt, caption: g.caption ?? '', category: g.category ?? '', featured: !!g.featured, width: g.width ?? undefined, height: g.height ?? undefined })),
      testimonials: testimonials.map((t) => ({ id: id(t), name: t.name, eventType: t.eventType ?? '', text: t.text, rating: t.rating ?? undefined })),
      fromDatabase: true,
    };
    if (!opts.preview) cache = { at: Date.now(), data };
    return data;
  } catch (err) {
    console.error('[content] database unavailable, using built-in defaults:', (err as Error).message);
    return fallbackData();
  }
}
