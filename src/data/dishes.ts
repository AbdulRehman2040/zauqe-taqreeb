// Dishes for the custom menu builder. No per-person prices are published:
// custom menus always go to "Request a Quote". Admins can add optional prices.
export interface CategorySeed { slug: string; name: string; order: number }
export interface DishSeed {
  slug: string;
  name: string;
  category: string; // category slug
  description: string;
  image: string;
  featured?: boolean;
  order: number;
}

export const defaultCategories: CategorySeed[] = [
  { slug: 'starters', name: 'Starters', order: 1 },
  { slug: 'welcome-drinks', name: 'Welcome Drinks', order: 2 },
  { slug: 'rice', name: 'Rice', order: 3 },
  { slug: 'curry-main', name: 'Curry & Main Dishes', order: 4 },
  { slug: 'bbq-grill', name: 'BBQ & Grill', order: 5 },
  { slug: 'bread', name: 'Bread', order: 6 },
  { slug: 'salad', name: 'Salad & Accompaniments', order: 7 },
  { slug: 'desserts', name: 'Desserts', order: 8 },
  { slug: 'refreshments', name: 'Refreshments', order: 9 },
];

const s = (slug: string) => `/images/stock/${slug}-640.webp`;

const raw: Array<[string, string, string, string, boolean?]> = [
  // [name, category, image slug, description, featured]
  // dish-* photos were supplied by the client for their signature dishes (see IMAGE-SOURCES.md).
  ['Hot & Sour Soup', 'starters', 'starters', 'A warming, tangy soup to open the evening.'],
  ['Crackers', 'starters', 'starters', 'Light, crisp crackers served as a starter.'],
  ['Arabian Puff', 'starters', 'starters', 'Flaky pastry puffs with a savoury chicken filling.'],
  ['Wonton', 'starters', 'starters', 'Crisp fried wontons served with dipping sauce.'],
  ['Fresh Juice', 'welcome-drinks', 'fresh-juice', 'Freshly squeezed seasonal juice to welcome guests.'],
  ['Mocktail Juice', 'welcome-drinks', 'fresh-juice', 'A chilled fruit mocktail served on arrival.'],
  ['Chicken Biryani', 'rice', 'dish-chicken-biryani', 'Layered basmati rice and spiced chicken, cooked in the Karachi style.', true],
  ['Beef Biryani', 'rice', 'beef-biryani', 'Fragrant basmati layered with slow-cooked beef and whole spices.'],
  ['Beef Raseeli Biryani', 'rice', 'dish-beef-raseeli-biryani', 'A moist, rich beef biryani with plenty of masala through the rice.', true],
  ['White Beef Biryani', 'rice', 'beef-biryani', 'A milder white biryani with tender beef and aromatic rice.'],
  ['Chicken Yakhni Pulao', 'rice', 'raita-salad', 'Rice cooked in a seasoned chicken stock, gently spiced.'],
  ['Chicken Qorma', 'curry-main', 'chicken-karahi', 'Chicken in a rich, mildly spiced qorma gravy.'],
  ['Chicken Karahi', 'curry-main', 'dish-chicken-karahi', 'Chicken cooked in a karahi with tomatoes, ginger and green chillies.', true],
  ['Chicken Green Karahi', 'curry-main', 'chicken-karahi', 'Karahi with a fresh green masala of coriander and chillies.'],
  ['Chicken Afghani Karahi', 'curry-main', 'chicken-karahi', 'A creamy, lightly spiced Afghani-style karahi.'],
  ['Chicken Tikka Karahi', 'curry-main', 'chicken-karahi', 'Smoky tikka pieces finished in a karahi masala.'],
  ['Chicken Balochi Karahi', 'curry-main', 'chicken-karahi', 'A Balochi-style karahi with a robust, peppery masala.'],
  ['Mutton Kunna Paya', 'curry-main', 'dish-mutton-kunna-paya', 'Slow-cooked mutton in a deep, rich gravy, served hot.', true],
  ['Chicken Tikka', 'bbq-grill', 'chicken-tikka', 'Marinated chicken grilled over charcoal.'],
  ['Chicken Behari Tikka', 'bbq-grill', 'chicken-tikka', 'Tender chicken in a Behari marinade, grilled until smoky.'],
  ['Chicken Balochi Tikka', 'bbq-grill', 'dish-chicken-balochi-tikka', 'Charcoal-grilled chicken with a simple Balochi spice rub.', true],
  ['Chicken Turkish Kebab', 'bbq-grill', 'dish-chicken-turkish-kebab', 'Hand-shaped chicken kebabs grilled on skewers.', true],
  ['Chicken Arabian Boti', 'bbq-grill', 'bbq-platter', 'Boneless chicken boti with an Arabian-style marinade.'],
  ['Chicken Lebanese Grill', 'bbq-grill', 'dish-chicken-lebanese-grill', 'Grilled chicken with a garlic and herb Lebanese marinade.', true],
  ['Chicken Chargah', 'bbq-grill', 'chicken-tikka', 'Whole marinated chicken, steamed and then fried.'],
  ['Fried Fish', 'bbq-grill', 'fried-fish', 'Masala-coated fish, fried until crisp.'],
  ['Naan', 'bread', 'naan-bread', 'Soft tandoor-baked naan.'],
  ['Milky Naan', 'bread', 'naan-bread', 'A soft, slightly sweet naan made with milk.'],
  ['Taftan', 'bread', 'naan-bread', 'Leavened, lightly sweet bread from the tandoor.'],
  ['Roti', 'bread', 'naan-bread', 'Fresh whole-wheat roti.'],
  ['Salad', 'salad', 'raita-salad', 'Fresh seasonal salad.'],
  ['Salad Bar', 'salad', 'raita-salad', 'A self-serve salad bar with a range of fresh salads.'],
  ['Salad Platter', 'salad', 'raita-salad', 'An arranged platter of fresh salads.'],
  ['Raita', 'salad', 'raita-salad', 'Cool yoghurt raita to go with rice and curries.'],
  ['Cherry Crunch', 'desserts', 'dish-cherry-crunch', 'A layered dessert of cream, cherries and a crunchy base.', true],
  ['Lab-e-Shireen', 'desserts', 'desserts', 'Creamy custard with fruit, jelly and vermicelli.'],
  ['Fruit Cocktail', 'desserts', 'desserts', 'Chilled mixed fruit in cream.'],
  ['Rabri Kheer', 'desserts', 'desserts', 'Slow-cooked rice kheer enriched with rabri.'],
  ['Gajjar Halwa', 'desserts', 'desserts', 'Carrot halwa cooked with milk, ghee and dry fruit.'],
  ['Almond Ice Cream', 'desserts', 'desserts', 'Almond ice cream served chilled.'],
  ['Gulab Jamun', 'desserts', 'desserts', 'Soft milk dumplings soaked in syrup.'],
  ['Dessert Bar', 'desserts', 'desserts', 'A selection of desserts for guests to choose from.'],
  ['Chai', 'refreshments', 'chai', 'Doodh patti chai to close the evening.'],
  ['Green Tea', 'refreshments', 'chai', 'Light green tea after the meal.'],
  ['Coffee', 'refreshments', 'chai', 'Hot coffee service.'],
  ['Paan', 'refreshments', 'chai', 'Traditional paan to finish.'],
];

export const slugify = (v: string) =>
  v.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

export const defaultDishes: DishSeed[] = raw.map(([name, category, image, description, featured], i) => ({
  slug: slugify(name),
  name,
  category,
  description,
  image: s(image),
  featured: !!featured,
  order: i + 1,
}));
