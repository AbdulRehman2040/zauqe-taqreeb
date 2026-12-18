// Extra content for each service page (/services/<slug>). The title, summary, body and photo come
// from the Services list in the admin panel; this adds what each page needs on top. A service added
// in the admin panel without an entry here still gets a page, with the general text below.
// Facts only from the client brief: packages, minimum guest count, custom menus, quotations.
export interface ServicePage {
  /** Event type preset in the WhatsApp message and the quote form. */
  eventType?: string;
  /** Search phrases the page is written for. */
  keyword: string;
  /** Short line under the title. {from} is the lowest package price. */
  lead: string;
  /** What we do for this kind of event. */
  includes: string[];
  /** Dishes from our menus to suggest (names as in the custom menu builder). */
  dishes: string[];
  faqs: { question: string; answer: string }[];
}

export const servicePages: Record<string, ServicePage> = {
  'wedding-catering': {
    eventType: 'Wedding', keyword: 'Wedding Catering in Karachi',
    lead: 'Baraat and mehndi menus for 200 guests or more, from {from} per guest.',
    includes: [
      'A menu planned with you, from the welcome drink to dessert',
      'Six set packages to choose from, or a custom menu',
      'Quantities planned for your guest count',
      'Food cooked for large numbers and served hot at your hall, marquee or home',
    ],
    dishes: ['Beef Raseeli Biryani', 'Chicken Karahi', 'Chicken Turkish Kebab', 'Mutton Kunna Paya', 'Cherry Crunch', 'Fresh Juice'],
    faqs: [
      { question: 'Can you cater both the mehndi and the baraat?', answer: 'Yes. Send us the date and guest count for each function, and we will send a quotation for each one.' },
      { question: 'What is the minimum guest count for a wedding package?', answer: 'Our set packages are for a minimum of 200 guests. For a smaller function, send us an inquiry and we will let you know what we can offer.' },
      { question: 'Can we change the dishes in a package?', answer: 'Yes. Mention the changes when you ask for a quotation, or build your own wedding menu with the Custom Menu builder.' },
    ],
  },
  'valima-catering': {
    eventType: 'Valima', keyword: 'Valima Catering in Karachi',
    lead: 'Valima menus with biryani, karahi, BBQ and desserts, from {from} per guest.',
    includes: [
      'Help choosing a package for the size of your valima',
      'Biryani, karahi, BBQ, breads, salads and desserts in one menu',
      'An estimate for your guest count on every package',
      'A written quotation before you confirm',
    ],
    dishes: ['White Beef Biryani', 'Chicken Tikka Karahi', 'Chicken Chargah', 'Chicken Arabian Boti', 'Gulab Jamun', 'Almond Ice Cream'],
    faqs: [
      { question: 'Which package should we choose for a valima?', answer: 'Any of our packages can be served at a valima. Compare them side by side on the packages page, or tell us your budget per guest and we will suggest one.' },
      { question: 'Can you add a dish that is not in the package?', answer: 'Yes. Mention it in your inquiry and it is added to your quotation.' },
      { question: 'How do we check our valima date?', answer: 'Send us the date on WhatsApp or through the quote form, and our team will confirm whether it is available.' },
    ],
  },
  'birthday-parties': {
    eventType: 'Birthday', keyword: 'Birthday Party Catering in Karachi',
    lead: 'Starters, mains and desserts for birthday parties at home, in a hall or at a venue.',
    includes: [
      'A menu for adults and children alike, from starters to dessert',
      'Set packages, or a custom menu of the dishes you choose',
      'Food for a party at home, in a hall or at a venue you pick',
      'A quotation for your guest count before you book',
    ],
    dishes: ['Chicken Biryani', 'Chicken Tikka', 'Arabian Puff', 'Wonton', 'Fruit Cocktail', 'Cherry Crunch'],
    faqs: [
      { question: 'Do you cater small birthday parties?', answer: 'Our set packages are for 200 guests or more. For a smaller party, send us an inquiry with your guest count and we will let you know what we can offer.' },
      { question: 'Can we choose our own dishes?', answer: 'Yes. Use the Custom Menu builder to pick the dishes, then request a quote.' },
      { question: 'How do I get a price for my party?', answer: 'Tell us the date, venue and guest count on WhatsApp or through the quote form, and our team will reply with a quotation.' },
    ],
  },
  'corporate-catering': {
    eventType: 'Corporate Event', keyword: 'Corporate Catering in Karachi',
    lead: 'Buffets and set menus for office events, launches, conferences and annual dinners.',
    includes: [
      'Buffets and set menus for your head count',
      'A written quotation your company can approve',
      'Menus planned around the timing of your event',
      'Pakistani dishes, BBQ, salads, desserts, chai and coffee',
    ],
    dishes: ['Chicken Yakhni Pulao', 'Chicken Karahi', 'Chicken Lebanese Grill', 'Salad Bar', 'Dessert Bar', 'Coffee'],
    faqs: [
      { question: 'Can you send a quotation for our company?', answer: 'Yes. Share the date, venue and head count, and we will send a quotation for a menu that suits the occasion.' },
      { question: 'Do you cater office events across Karachi?', answer: 'Yes, we cater events at venues across Karachi. Tell us the venue when you send your inquiry.' },
      { question: 'Can the menu be changed for our event?', answer: 'Yes. Ask for changes to any package, or build a custom menu and request a quote.' },
    ],
  },
  'private-gatherings': {
    eventType: 'Family Gathering', keyword: 'Dawat and Private Event Catering in Karachi',
    lead: 'Dawats, milads, family get-togethers and private events, cooked the traditional way.',
    includes: [
      'Traditional Pakistani dishes for family dawats and milads',
      'Set packages, or the exact dishes you want',
      'Food served at your home or the venue you choose',
      'A quotation for your guest count',
    ],
    dishes: ['Chicken Qorma', 'Chicken Biryani', 'Mutton Kunna Paya', 'Taftan', 'Gajjar Halwa', 'Chai'],
    faqs: [
      { question: 'Can you cater a dawat at home?', answer: 'Yes, we cater events at homes and venues across Karachi. Tell us your area and the number of guests.' },
      { question: 'Can we choose the dishes ourselves?', answer: 'Yes. Pick them in the Custom Menu builder, or list them in your WhatsApp message, and we will send a quotation.' },
      { question: 'What is the minimum booking?', answer: 'Our set packages are for a minimum of 200 guests. For a smaller gathering, send us an inquiry and we will let you know what we can offer.' },
    ],
  },
  'event-planning': {
    keyword: 'Event Food Planning in Karachi',
    lead: 'Help planning your event menu, quantities, timings and food service on the day.',
    includes: [
      'Choosing the menu with you, function by function',
      'Planning food quantities for your guest count',
      'Timing the food service around your event',
      'Organising the food service at your venue',
    ],
    dishes: [],
    faqs: [
      { question: 'What does event planning cover?', answer: 'We help you choose the menu, plan quantities for your guest count and organise the food service at your venue.' },
      { question: 'Can you plan the food for several functions?', answer: 'Yes. Send us the dates and guest counts for each function, and we will plan and quote for each one.' },
      { question: 'How do we start?', answer: 'Send us your event date, venue and guest count on WhatsApp or through the quote form, and our team will get in touch.' },
    ],
  },
};

export const generalServicePage: ServicePage = {
  keyword: 'Catering in Karachi',
  lead: 'Catering across Karachi, with set packages from {from} per guest or a menu built for you.',
  includes: [
    'A menu planned with you',
    'Set packages, or a custom menu',
    'Quantities planned for your guest count',
    'A quotation before you confirm',
  ],
  dishes: ['Chicken Biryani', 'Chicken Karahi', 'Chicken Balochi Tikka', 'Cherry Crunch'],
  faqs: [],
};
