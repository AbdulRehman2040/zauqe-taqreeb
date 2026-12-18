// Default business information. Used to seed MongoDB and as a fallback when the
// database cannot be reached. Live values are edited in Admin > Website Content.
export const defaultBusiness = {
  name: 'Zauq-e-Taqreeb',
  tagline: 'Your Vision, Our Expertise',
  secondaryTagline: 'Good Food, Great Mood',
  city: 'Karachi',
  country: 'Pakistan',
  email: 'zauqetaqreeb@gmail.com',
  contacts: [
    { name: 'Abu Baker Zafar', phone: '0323-8234457', whatsapp: '923238234457', photo: '/images/team/abu-baker-zafar-800.webp' },
    { name: 'Basit Khatri', phone: '0323-3325612', whatsapp: '923233325612', photo: '/images/team/basit-khatri-800.webp' },
  ],
  social: {
    instagram: 'https://www.instagram.com/zauqetaqreeb/',
    facebook: 'https://www.facebook.com/profile.php?id=61597488335565',
    tiktok: 'https://www.tiktok.com/@zauqetaqreeb',
  },
  logo: '/brand/logo-gold-480.webp',
  favicon: '/favicon.png',
};

export type Business = typeof defaultBusiness;

export const eventTypes = [
  'Wedding',
  'Valima',
  'Mehndi / Mayun',
  'Birthday',
  'Corporate Event',
  'Family Gathering',
  'Private Event',
  'Other',
] as const;

/** A contact's photo: the saved one, or the default photo for the same WhatsApp number. */
export function contactPhoto(p: { whatsapp: string; photo?: string }): string {
  return p.photo || defaultBusiness.contacts.find((d) => d.whatsapp === p.whatsapp)?.photo || '';
}
