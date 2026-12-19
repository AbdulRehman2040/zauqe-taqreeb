import { z } from 'zod';
import { imageRef } from './catalog';

const t = (max: number) => z.string().trim().max(max);
const req = (max: number) => t(max).min(1, 'Required');
const https = z.string().trim().max(300).refine((v) => v === '' || /^https:\/\/[^\s"'<>]+$/.test(v), 'Use a full https:// address');
const seo = z.object({ title: req(70), description: req(170) });

export const contentSchema = z.object({
  business: z.object({
    name: req(60), tagline: t(120), secondaryTagline: t(120), city: req(60), country: req(60),
    email: z.email().max(200),
    contacts: z.array(z.object({ name: req(80), phone: req(20), whatsapp: z.string().regex(/^92\d{9,10}$/, 'WhatsApp number like 923238234457'), photo: imageRef.optional().default('') })).min(1).max(4),
    social: z.object({ instagram: https, facebook: https, tiktok: https }),
    logo: imageRef, favicon: imageRef,
  }),
  hero: z.object({ eyebrow: t(80), heading: req(120), subheading: t(400), priceNote: t(120), image: imageRef, imageAlt: t(200), dishImage: imageRef, dishImageAlt: t(200) }),
  home: z.object({
    features: z.array(z.object({ title: req(60), text: t(200) })).max(4),
    packagesHeading: req(120), packagesIntro: t(400), servicesHeading: req(120), servicesIntro: t(400),
    dishesHeading: req(120), dishesIntro: t(400), menuTeaserHeading: req(120), menuTeaserText: t(400), menuTeaserImage: imageRef,
    whyHeading: req(120), whyItems: z.array(z.object({ title: req(80), text: t(300) })).max(8),
    galleryHeading: req(120), galleryIntro: t(300), reviewsHeading: req(120), ctaHeading: req(120), ctaText: t(400), ctaImage: imageRef,
  }),
  about: z.object({ heading: req(120), intro: t(400), body: t(5000), image: imageRef, imageAlt: t(200), collage: z.array(z.object({ image: imageRef, alt: t(200) })).max(4) }),
  faqs: z.array(z.object({ question: req(200), answer: req(1500) })).max(30),
  footer: z.object({ text: t(400) }),
  seo: z.object({ home: seo, packages: seo, customMenu: seo, services: seo, gallery: seo, about: seo, quote: seo, contact: seo, privacy: seo }),
});

/** Search Console and Bing verification codes. Accepts the bare code or the whole meta tag the search engine shows. */
const verificationCode = z.string().trim().max(400)
  .transform((v) => (v.match(/content\s*=\s*["']([^"']+)["']/i)?.[1] ?? v).trim())
  .refine((v) => v === '' || /^[A-Za-z0-9_-]{8,100}$/.test(v), 'Paste the code, or the whole meta tag the search engine gives you');

export const configSchema = z.object({
  email: z.object({
    recipients: z.array(z.email().max(200)).max(10),
    sendCustomerConfirmation: z.boolean(),
    reminderDaysBefore: z.coerce.number().int().min(0).max(30),
  }),
  analytics: z.object({
    ga4Id: z.string().trim().max(20).refine((v) => v === '' || /^G-[A-Z0-9]{4,15}$/.test(v), 'GA4 IDs look like G-XXXXXXXXXX'),
    gtmId: z.string().trim().max(20).refine((v) => v === '' || /^GTM-[A-Z0-9]{4,15}$/.test(v), 'Tag Manager IDs look like GTM-XXXXXXX'),
    metaPixelId: z.string().trim().max(20).refine((v) => v === '' || /^\d{6,20}$/.test(v), 'Meta Pixel IDs are numbers only'),
  }),
  site: z.object({ quickQuoteEnabled: z.boolean(), maintenanceNote: t(300) }),
  search: z.object({ googleVerification: verificationCode, bingVerification: verificationCode }).default({ googleVerification: '', bingVerification: '' }),
});
