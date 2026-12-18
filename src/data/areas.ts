// Karachi area pages (/areas/<slug>). Ordered by how often each area comes up in catering searches
// and on Karachi catering and wedding directories (see the PR notes). Every line is plain local
// geography: no venues, addresses, reviews or delivery promises are claimed here.
export interface Area {
  slug: string;
  name: string;
  /** Other spellings people search with. */
  aka: string[];
  /** The search phrases this page is written for. */
  phrases: string[];
  /** Parts of the area, as people name them. */
  parts: string;
  /** One or two sentences about events in the area, in our own words. */
  /** {from} is replaced with the lowest package price. */
  intro: string;
  /** What to tell us when asking from this area. */
  tip: string;
  image: string;
  imageAlt: string;
  nearby: string[];
}

const img = (s: string) => `/images/stock/${s}-1200.webp`;

export const areas: Area[] = [
  {
    slug: 'dha', name: 'DHA', aka: ['Defence', 'DHA Karachi', 'Defence Housing Authority'],
    phrases: ['catering services in DHA Karachi', 'caterers in DHA', 'wedding catering DHA Karachi'],
    parts: 'Phases 1 to 8, including Zamzama, Khayaban-e-Ittehad, Khayaban-e-Shahbaz, Bukhari Commercial, Badar Commercial and the Sea View side',
    intro: 'From a family dawat at home in Phase 6 to a valima at a marquee near Khayaban-e-Ittehad, we bring the full menu to your venue in DHA.',
    tip: 'Tell us the phase and the venue, and whether the food will be served in a lawn, a hall or at home, so we can plan the setup.',
    image: img('wedding-buffet'), imageAlt: 'A wedding buffet with curries in chafing dishes', nearby: ['clifton', 'pechs'],
  },
  {
    slug: 'clifton', name: 'Clifton', aka: ['Clifton Karachi'],
    phrases: ['catering services in Clifton Karachi', 'caterers in Clifton', 'event catering Clifton'],
    parts: 'Blocks 1 to 9, Boat Basin, Do Talwar, Teen Talwar, Bath Island, Kehkashan and the sea front',
    intro: 'Clifton events range from office dinners near Boat Basin to wedding functions by the sea front. We cater them with set packages or a menu built for you.',
    tip: 'Share the block and the venue name, and the time the food should be ready.',
    image: img('hero-feast'), imageAlt: 'A spread of Pakistani dishes served for an event', nearby: ['dha', 'pechs'],
  },
  {
    slug: 'gulshan-e-iqbal', name: 'Gulshan-e-Iqbal', aka: ['Gulshan', 'Gulshan e Iqbal', 'Gulshan-e-Iqbal Karachi'],
    phrases: ['catering in Gulshan-e-Iqbal', 'caterers in Gulshan Karachi', 'wedding catering Gulshan-e-Iqbal'],
    parts: 'Blocks 1 to 19, along University Road and Rashid Minhas Road, around Nipa Chowrangi, Maskan, Hassan Square and Gulshan Chowrangi',
    intro: 'From banquet halls along Rashid Minhas Road to homes in Block 13, we cater baraats, valimas, birthdays and dawats in Gulshan-e-Iqbal with menus from {from} per guest.',
    tip: 'Tell us the block and the hall or street, and the guest count for each function if you have more than one.',
    image: img('buffet-food'), imageAlt: 'Curries in open chafing dishes at a catering buffet', nearby: ['gulistan-e-jauhar', 'federal-b-area', 'scheme-33'],
  },
  {
    slug: 'gulistan-e-jauhar', name: 'Gulistan-e-Jauhar', aka: ['Gulistan-e-Johar', 'Johar', 'Jauhar'],
    phrases: ['catering services in Gulistan-e-Johar Karachi', 'caterers in Gulistan-e-Jauhar', 'catering Johar'],
    parts: 'Blocks 1 to 20, Johar Mor, Johar Chowrangi, Kamran Chowrangi, Perfume Chowk and the streets towards Safoora',
    intro: 'Whether it is a mehndi in a Johar banquet or a milad at home in Block 13, we plan the menu, the quantities and the serving for your guests.',
    tip: 'Share the block and the venue, and tell us if the food is for one function or several on different days.',
    image: img('menu-spread'), imageAlt: 'Biryani, karahi and naan laid out for a family event', nearby: ['gulshan-e-iqbal', 'scheme-33', 'malir'],
  },
  {
    slug: 'north-nazimabad', name: 'North Nazimabad', aka: ['Nazimabad', 'North Nazimabad Karachi'],
    phrases: ['caterers in North Nazimabad', 'catering services North Nazimabad Karachi'],
    parts: 'Blocks A to T, Hyderi, Five Star Chowrangi, KDA Chowrangi, Sakhi Hassan and along Shahrah-e-Sher Shah Suri',
    intro: 'We cater wedding functions, aqeeqahs and Eid dawats in North Nazimabad. Pick a package or build your own menu of biryani, karahi, BBQ and desserts.',
    tip: 'Tell us the block and the venue, and whether you want BBQ cooked live or served with the rest of the food.',
    image: img('bbq-platter'), imageAlt: 'A platter of chicken tikka and kebabs from the grill', nearby: ['federal-b-area', 'gulshan-e-iqbal'],
  },
  {
    slug: 'pechs', name: 'PECHS', aka: ['Tariq Road', 'Bahadurabad', 'PECHS Karachi'],
    phrases: ['caterers in PECHS', 'catering Tariq Road Karachi', 'caterers Bahadurabad'],
    parts: 'PECHS Blocks 2 and 6, Tariq Road, Nursery, Kashmir Road and the nearby Bahadurabad and Dhoraji',
    intro: 'Central Karachi events around Tariq Road and Bahadurabad, from shaadi functions to office lunches off Shahrah-e-Faisal, served with our set packages or a custom menu.',
    tip: 'Share the venue and the road it is on, and the time your guests will be seated.',
    image: img('corporate-catering'), imageAlt: 'A buffet laid out for an office event', nearby: ['gulshan-e-iqbal', 'clifton', 'dha', 'federal-b-area'],
  },
  {
    slug: 'federal-b-area', name: 'Federal B Area', aka: ['FB Area', 'F.B. Area', 'Gulberg'],
    phrases: ['caterers in FB Area Karachi', 'catering Federal B Area'],
    parts: 'Blocks 1 to 22, Ayesha Manzil, Karimabad, Water Pump, Gulberg and Azizabad',
    intro: 'From a valima near Ayesha Manzil to a birthday at home in Block 13, we bring hot, freshly cooked Pakistani food to your event in FB Area.',
    tip: 'Tell us the block and the venue, and the dishes your family wants on the menu.',
    image: img('chicken-biryani'), imageAlt: 'A plate of chicken biryani', nearby: ['north-nazimabad', 'gulshan-e-iqbal', 'pechs'],
  },
  {
    slug: 'scheme-33', name: 'Scheme 33', aka: ['Gulzar-e-Hijri', 'Super Highway', 'Scheme-33'],
    phrases: ['caterers in Scheme 33 Karachi', 'catering Gulzar-e-Hijri'],
    parts: 'Gulzar-e-Hijri and the housing societies along the Super Highway, towards Safoora Chowrangi and Sachal Goth',
    intro: 'For events in Gulzar-e-Hijri and the societies along the Super Highway, share the society and the venue, and we will plan the menu for your guest count.',
    tip: 'Name the society and the venue, since Scheme 33 covers a wide area.',
    image: img('kebab'), imageAlt: 'Chicken kebabs on skewers', nearby: ['gulistan-e-jauhar', 'gulshan-e-iqbal', 'bahria-town'],
  },
  {
    slug: 'bahria-town', name: 'Bahria Town Karachi', aka: ['Bahria Town', 'Bahria'],
    phrases: ['catering Bahria Town Karachi', 'caterers in Bahria Town'],
    parts: 'Bahria Town Karachi off the M-9 motorway, across its precincts',
    intro: 'Planning a wedding function or a family event in Bahria Town Karachi? Ask us with your precinct and venue, and we will confirm the date and send a quotation.',
    tip: 'Tell us the precinct and the venue, since Bahria Town is outside the city centre.',
    image: img('hero-buffet'), imageAlt: 'A long buffet line at a wedding', nearby: ['scheme-33', 'malir'],
  },
  {
    slug: 'malir', name: 'Malir', aka: ['Malir Cantt', 'Model Colony', 'Malir Karachi'],
    phrases: ['catering services in Malir Karachi', 'caterers Malir Cantt'],
    parts: 'Malir Cantt, Malir City, Model Colony, Saudabad, Jinnah Avenue and the areas near Jinnah International Airport',
    intro: 'For weddings, dawats and family gatherings in Malir and Model Colony, choose a package from {from} per guest or tell us the dishes you want.',
    tip: 'Share the part of Malir and the venue, and the date and guest count.',
    image: img('chicken-karahi'), imageAlt: 'Chicken karahi in a traditional karahi pan', nearby: ['gulistan-e-jauhar', 'bahria-town'],
  },
];

export const areaBySlug = (slug: string) => areas.find((a) => a.slug === slug);
