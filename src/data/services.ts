export interface ServiceSeed { slug: string; title: string; summary: string; body: string; image: string; order: number }
const img = (s: string) => `/images/stock/${s}-1200.webp`;
export const defaultServices: ServiceSeed[] = [
  { slug: 'wedding-catering', title: 'Wedding Catering', image: img('svc-wedding-hall'), order: 1,
    summary: 'Full wedding menus for baraat and mehndi, planned around your guest list and budget.',
    body: 'We plan the menu with you, from the welcome drink to dessert, and cook for large guest counts so that every table is served hot. Choose one of our set packages or build your own menu.' },
  { slug: 'valima-catering', title: 'Valima Catering', image: img('svc-valima-couple'), order: 2,
    summary: 'Valima menus with biryani, karahi, BBQ and desserts your families will remember.',
    body: 'Valima menus are usually the largest of the wedding events. Tell us your guest count and preferences and we will suggest a package or a custom menu to match.' },
  { slug: 'birthday-parties', title: 'Birthday Parties', image: img('svc-birthday-sweets'), order: 3,
    summary: 'Food for birthday celebrations at home, in a hall or at a venue of your choice.',
    body: 'From a family birthday dinner to a large party, we can put together a menu of starters, mains and desserts for your guests.' },
  { slug: 'corporate-catering', title: 'Corporate Catering', image: img('svc-corporate-buffet'), order: 4,
    summary: 'Buffets and set menus for office events, launches, conferences and annual dinners.',
    body: 'We cater corporate events across Karachi. Share the date, venue and head count, and we will send a quotation for a menu that suits the occasion.' },
  { slug: 'private-gatherings', title: 'Private Gatherings', image: img('svc-private-bbq'), order: 5,
    summary: 'Dawats, family get-togethers and private events, cooked the traditional way.',
    body: 'For family gatherings, dawats, milads and other private events, choose a package or tell us the dishes you would like served.' },
  { slug: 'event-planning', title: 'Event Planning', image: img('svc-event-mehndi'), order: 6,
    summary: 'Help planning your event menu, quantities, timings and service on the day.',
    body: 'Planning food for a large event takes care. We help you choose the menu, plan quantities for your guest count and organise the food service at your venue.' },
];
