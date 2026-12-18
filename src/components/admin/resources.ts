// Field definitions for each catalogue section. The server validates everything again.
export type FieldType = 'text' | 'textarea' | 'number' | 'checkbox' | 'select' | 'lines' | 'image' | 'date';
export interface FieldDef {
  key: string; label: string; type: FieldType; required?: boolean; hint?: string; options?: { value: string; label: string }[];
  optionsFrom?: 'categories' | 'galleryCategories'; nullable?: boolean; wide?: boolean; rows?: number; placeholder?: string; createOnly?: boolean;
}
export interface ResourceConfig {
  name: string; label: string; plural: string; folder?: string; layout: 'list' | 'grid'; canDelete: boolean; reorder: boolean;
  title: (i: any) => string; // eslint-disable-line @typescript-eslint/no-explicit-any
  subtitle?: (i: any) => string; // eslint-disable-line @typescript-eslint/no-explicit-any
  image?: string; fields: FieldDef[]; defaults: Record<string, unknown>; publishKey?: string; note?: string;
}
const rs = (n?: number | null) => (n === null || n === undefined ? '' : `Rs. ${Math.round(n).toLocaleString('en-PK')}`);

export const RESOURCE_CONFIG: Record<string, ResourceConfig> = {
  packages: {
    name: 'packages', label: 'package', plural: 'packages', folder: 'packages', layout: 'list', canDelete: false, reorder: true, image: 'image', publishKey: 'published',
    title: (i) => `${i.number ? `${i.number} · ` : ''}${i.name}`,
    subtitle: (i) => `${rs(i.pricePerHead)} per head · minimum ${i.minGuests} guests · ${i.items?.length ?? 0} dishes`,
    note: 'Price changes apply to new inquiries straight away. Bookings and quotations already made keep the price they were made with.',
    defaults: { name: '', number: '', pricePerHead: '', minGuests: 200, items: [], highlights: [], summary: '', description: '', image: '', menuCard: '', featured: false, published: true },
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'number', label: 'Label on the card', type: 'text', placeholder: 'Package 3' },
      { key: 'pricePerHead', label: 'Price per head (PKR)', type: 'number', required: true },
      { key: 'minGuests', label: 'Minimum guests', type: 'number', required: true },
      { key: 'slug', label: 'Web address', type: 'text', hint: 'Lowercase words and hyphens, used in /packages/…. Leave empty to make it from the name.' },
      { key: 'summary', label: 'Short description', type: 'textarea', rows: 2, wide: true },
      { key: 'items', label: 'Dishes, one per line', type: 'lines', rows: 9, wide: true, required: true },
      { key: 'highlights', label: 'Highlights, one per line (up to 6)', type: 'lines', rows: 3, wide: true },
      { key: 'description', label: 'Longer description', type: 'textarea', rows: 4, wide: true },
      { key: 'image', label: 'Photo', type: 'image', wide: true },
      { key: 'menuCard', label: 'Menu card image', type: 'image', wide: true, hint: 'Your own menu card design. Shown on the package cards and package page, where visitors can tap to enlarge or download it.' },
      { key: 'featured', label: 'Featured on the website', type: 'checkbox' },
      { key: 'published', label: 'Show on the website', type: 'checkbox' },
    ],
  },
  categories: {
    name: 'categories', label: 'category', plural: 'categories', layout: 'list', canDelete: true, reorder: true, publishKey: 'published',
    title: (i) => i.name, subtitle: (i) => i.slug,
    defaults: { name: '', published: true },
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'slug', label: 'Code', type: 'text', hint: 'Leave empty to make it from the name. Dishes use this code.', createOnly: true },
      { key: 'published', label: 'Show in the menu builder', type: 'checkbox' },
    ],
  },
  dishes: {
    name: 'dishes', label: 'dish', plural: 'dishes', folder: 'dishes', layout: 'list', canDelete: true, reorder: true, image: 'image', publishKey: 'available',
    title: (i) => i.name, subtitle: (i) => `${i.categoryName ?? i.category}${i.pricePerPerson ? ` · ${rs(i.pricePerPerson)} per person` : ' · price on request'}`,
    note: 'Dishes without a price show “Request a quote” in the menu builder.',
    defaults: { name: '', category: '', description: '', pricePerPerson: '', image: '', available: true, featured: false },
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'category', label: 'Category', type: 'select', optionsFrom: 'categories', required: true },
      { key: 'pricePerPerson', label: 'Price per person (PKR)', type: 'number', nullable: true, hint: 'Optional' },
      { key: 'description', label: 'Description', type: 'textarea', rows: 2, wide: true },
      { key: 'image', label: 'Photo', type: 'image', wide: true },
      { key: 'available', label: 'Available in the menu builder', type: 'checkbox' },
      { key: 'featured', label: 'Feature on the home page', type: 'checkbox' },
    ],
  },
  services: {
    name: 'services', label: 'service', plural: 'services', folder: 'services', layout: 'list', canDelete: true, reorder: true, image: 'image', publishKey: 'published',
    title: (i) => i.title, subtitle: (i) => i.summary ?? '',
    defaults: { title: '', summary: '', body: '', image: '', published: true },
    fields: [
      { key: 'title', label: 'Title', type: 'text', required: true },
      { key: 'slug', label: 'Web anchor', type: 'text', hint: 'Leave empty to make it from the title.' },
      { key: 'summary', label: 'Summary', type: 'textarea', rows: 2, wide: true },
      { key: 'body', label: 'Description', type: 'textarea', rows: 6, wide: true },
      { key: 'image', label: 'Photo', type: 'image', wide: true },
      { key: 'published', label: 'Show on the website', type: 'checkbox' },
    ],
  },
  gallery: {
    name: 'gallery', label: 'photo', plural: 'photos', folder: 'gallery', layout: 'grid', canDelete: true, reorder: true, image: 'url', publishKey: 'published',
    title: (i) => i.caption || i.alt, subtitle: (i) => i.category,
    note: 'Add photos from your own events only. The gallery page stays hidden from Google until it has published photos.',
    defaults: { url: '', alt: '', caption: '', category: 'Food Presentation', featured: false, published: true },
    fields: [
      { key: 'url', label: 'Photo', type: 'image', required: true, wide: true },
      { key: 'alt', label: 'Describe the photo', type: 'text', required: true, wide: true, hint: 'For screen readers and Google, for example: Mutton biryani served at a valima in Gulshan.' },
      { key: 'caption', label: 'Caption', type: 'text', wide: true },
      { key: 'category', label: 'Category', type: 'select', optionsFrom: 'galleryCategories' },
      { key: 'featured', label: 'Show on the home page', type: 'checkbox' },
      { key: 'published', label: 'Published', type: 'checkbox' },
    ],
  },
  testimonials: {
    name: 'testimonials', label: 'testimonial', plural: 'testimonials', layout: 'list', canDelete: true, reorder: true, publishKey: 'published',
    title: (i) => i.name, subtitle: (i) => `${i.eventType ?? ''}${i.rating ? ` · ${'★'.repeat(i.rating)}` : ''} · “${String(i.text ?? '').slice(0, 90)}${String(i.text ?? '').length > 90 ? '…' : ''}”`,
    note: 'Only add real reviews from real customers, with their permission. Reviews show on the website only when published.',
    defaults: { name: '', eventType: '', eventDate: '', rating: '', text: '', published: false },
    fields: [
      { key: 'name', label: 'Customer name', type: 'text', required: true },
      { key: 'eventType', label: 'Event', type: 'text', placeholder: 'Valima' },
      { key: 'eventDate', label: 'Event date', type: 'date' },
      { key: 'rating', label: 'Rating', type: 'select', nullable: true, options: [{ value: '', label: 'No rating' }, ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} stars` }))] },
      { key: 'text', label: 'What they said', type: 'textarea', rows: 5, wide: true, required: true },
      { key: 'published', label: 'Show on the website', type: 'checkbox' },
    ],
  },
};
