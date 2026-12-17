// The six real Zauq-e-Taqreeb packages, exactly as supplied by the client.
// Seeded into MongoDB; the live website reads packages from the database.
export interface PackageSeed {
  slug: string;
  number: string;
  name: string;
  pricePerHead: number;
  minGuests: number;
  items: string[];
  highlights: string[];
  summary: string;
  image: string;
  menuCard: string;
  featured: boolean;
  order: number;
}

const img = (slug: string) => `/images/stock/${slug}-1200.webp`;

export const defaultPackages: PackageSeed[] = [
  {
    slug: 'classic', number: '01', name: 'Classic', pricePerHead: 650, minGuests: 200,
    items: ['Chicken Biryani', 'Chicken Qurma', 'Lab-e-Shireen', 'Taftan', 'Naan', 'Salad', 'Raita'],
    highlights: ['Chicken Biryani', 'Chicken Qurma', 'Lab-e-Shireen'],
    summary: 'A classic Karachi spread of biryani and qurma, finished with Lab-e-Shireen.',
    image: img('dish-chicken-biryani'), menuCard: '/menus/menu-classic-650.jpg', featured: true, order: 1,
  },
  {
    slug: 'delight', number: '02', name: 'Delight', pricePerHead: 950, minGuests: 200,
    items: ['Chicken Afghani Karahi', 'Chicken Behari Tikka', 'Beef Biryani', 'Arabian Puff', 'Fruit Cocktail', 'Naan', 'Taftan', 'Raita', 'Salad Platter'],
    highlights: ['Chicken Afghani Karahi', 'Chicken Behari Tikka', 'Beef Biryani'],
    summary: 'Afghani karahi and Behari tikka with beef biryani, plus a starter and dessert.',
    image: img('chicken-karahi'), menuCard: '/menus/menu-delight-950.jpg', featured: false, order: 2,
  },
  {
    slug: 'signature', number: '03', name: 'Signature', pricePerHead: 1010, minGuests: 200,
    items: ['Chicken Yakhni Pulao', 'Chicken Green Karahi', 'Chicken Turkish Kebab', 'Arabian Puff', 'Gajjar Halwa', 'Naan', 'Taftan', 'Salad Platter', 'Raita'],
    highlights: ['Chicken Yakhni Pulao', 'Chicken Green Karahi', 'Chicken Turkish Kebab'],
    summary: 'Yakhni pulao, green karahi and Turkish kebab, finished with warm Gajjar Halwa.',
    image: img('dish-chicken-turkish-kebab'), menuCard: '/menus/menu-signature-1010.jpg', featured: false, order: 3,
  },
  {
    slug: 'premium', number: '04', name: 'Premium', pricePerHead: 1100, minGuests: 200,
    items: ['Mocktail Juice', 'Chicken Biryani', 'Chicken Karahi', 'Chicken Balochi Tikka', 'Wonton', 'Rabri Kheer', 'Naan', 'Taftan', 'Salad Bar', 'Raita'],
    highlights: ['Chicken Biryani', 'Chicken Karahi', 'Chicken Balochi Tikka'],
    summary: 'A welcome mocktail, biryani, karahi and Balochi tikka, with a full salad bar.',
    image: img('dish-chicken-balochi-tikka'), menuCard: '/menus/menu-premium-1100.jpg', featured: true, order: 4,
  },
  {
    slug: 'royal', number: '05', name: 'Royal', pricePerHead: 1400, minGuests: 200,
    items: ['Fresh Juice', 'Beef Biryani White', 'Chicken Tikka Karahi', 'Chicken Arabian Boti', 'Chicken Chargah', 'Fruit Cocktail', 'Naan', 'Taftan', 'Salad Platter'],
    highlights: ['Beef Biryani White', 'Chicken Tikka Karahi', 'Chicken Chargah'],
    summary: 'White beef biryani, tikka karahi, Arabian boti and whole chicken chargah.',
    image: img('beef-biryani'), menuCard: '/menus/menu-royal-1400.jpg', featured: true, order: 5,
  },
  {
    slug: 'grand-feast', number: '06', name: 'Grand Feast', pricePerHead: 1400, minGuests: 200,
    items: ['Chicken Biryani', 'Mutton Kunna Paya', 'Chicken Turkish Kebab', 'Fish Fried', 'Almond Ice Cream', 'Gulab Jamun', 'Tandoor', 'Taftan', 'Salad Bar', 'Raita', 'Chai + Green Tea'],
    highlights: ['Mutton Kunna Paya', 'Chicken Turkish Kebab', 'Fish Fried'],
    summary: 'Mutton kunna paya, fried fish and Turkish kebab, two desserts and chai to close.',
    image: img('dish-mutton-kunna-paya'), menuCard: '/menus/menu-grandfeast-1400.jpg', featured: false, order: 6,
  },
];
