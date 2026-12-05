import { Product } from '../types';

export const BOUTIQUE_GALLERY_PRESETS = [
  {
    label: 'Household Essentials Set',
    url: '/src/assets/images/cat_household_essentials_1796466399253.jpg',
  },
  {
    label: 'Handbags, Sneakers & Heels',
    url: '/src/assets/images/fashion_bags_shoes_1796467350115.jpg',
  },
  {
    label: 'Cotton T-Shirts & Casual Wear',
    url: '/src/assets/images/fashion_clothes_tees_1796467350819.jpg',
  },
  {
    label: 'Evening Gowns & Heels',
    url: '/src/assets/images/fashion_gowns_heels_1796467350202.jpg',
  },
  {
    label: 'Velvet Clutch & Accessories',
    url: '/src/assets/images/product_boutique_accessories_1796461325272.jpg',
  },
  {
    label: 'Ankara Gowns & Two-Piece',
    url: '/src/assets/images/native_ankara_styles_1796470208599.jpg',
  },
  {
    label: 'Aso-Oke & Auto-Gele Set',
    url: '/src/assets/images/native_asooke_outfit_1796470209156.jpg',
  },
  {
    label: 'Lace Gown & Wrapper',
    url: '/src/assets/images/native_lace_gown_1796470211390.jpg',
  },
  {
    label: 'Senator Wear (Men & Women)',
    url: '/src/assets/images/native_senator_wear_1796470210750.jpg',
  },
  {
    label: 'Agbada & Grand Boubou',
    url: '/src/assets/images/native_agbada_boubou_1796470211041.jpg',
  },
  {
    label: 'Kaftan, Buba & Iro Set',
    url: '/src/assets/images/native_kaftan_irobuba_1796470210664.jpg',
  },
  {
    label: 'Nigerian Food Items',
    url: '/src/assets/images/cat_food_items_1796466400264.jpg',
  },
  {
    label: 'Grocery & Pantry Pack',
    url: '/src/assets/images/cat_grocery_items_1796466399538.jpg',
  },
  {
    label: 'Toiletries & Body Care',
    url: '/src/assets/images/cat_toiletries_care_1796466401123.jpg',
  },
  {
    label: 'Gift Hamper & Variety',
    url: '/src/assets/images/cat_variety_more_1796466400895.jpg',
  },
];

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'starter-household-vacuum-towel-set',
    name: 'Insulated Stainless Flask & Plush Towel Home Set',
    category: 'Household Essentials',
    priceNgn: 18500,
    description:
      'Durable double-wall insulated flask paired with soft absorbent cotton towels and ceramic airtight kitchen canisters for everyday home organization.',
    imageUrl: '/src/assets/images/cat_household_essentials_1796466399253.jpg',
    inStock: true,
    featured: true,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-fashion-handbags-shoes-set',
    name: 'Structured Leather Handbag, Sneakers & Gold Heels Collection',
    category: 'Fashion - Bags, Clothes, Shoes and More',
    subCategory: 'Bags, Shoes & Clothes',
    sizes: 'EU 37–43 (Shoes) · Medium/Large (Bags)',
    priceNgn: 38500,
    description:
      'Chic deep plum and blush structured top-handle handbags paired with crisp athletic sneakers and metallic gold block heels for work, outings, and weekend wear.',
    imageUrl: '/src/assets/images/fashion_bags_shoes_1796467350115.jpg',
    inStock: true,
    featured: true,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-fashion-cotton-tees-denim',
    name: 'Premium Cotton T-Shirts, Denim Jeans & Casual Blazer',
    category: 'Fashion - Bags, Clothes, Shoes and More',
    subCategory: 'Bags, Shoes & Clothes',
    sizes: 'S, M, L, XL, XXL',
    priceNgn: 26000,
    description:
      'Breathable 100% combed cotton crew-neck T-shirts in plum, crisp white, and navy, styled alongside slim-fit blue denim jeans and smart casual outerwear.',
    imageUrl: '/src/assets/images/fashion_clothes_tees_1796467350819.jpg',
    inStock: true,
    featured: true,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-fashion-chiffon-evening-gown',
    name: 'Plum & Champagne Chiffon Evening Gown with Heels',
    category: 'Fashion - Bags, Clothes, Shoes and More',
    subCategory: 'Bags, Shoes & Clothes',
    sizes: 'UK 8, 10, 12, 14, 16, 18',
    priceNgn: 54000,
    description:
      'Flowing pleated plum chiffon evening gown with draped champagne bodice, designed for dinners, celebrations, and special occasions.',
    imageUrl: '/src/assets/images/fashion_gowns_heels_1796467350202.jpg',
    inStock: true,
    featured: true,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-fashion-velvet-clutch-bags',
    name: 'Royal Velvet Handbag Clutch, Shoes & Accessories Set',
    category: 'Fashion - Bags, Clothes, Shoes and More',
    subCategory: 'Bags, Shoes & Clothes',
    sizes: 'One Size Clutch · EU 38–42 Heels',
    priceNgn: 24500,
    description:
      'Plush royal purple velvet handbag clutch with polished gold chain strap, paired with champagne pearl accessories and printed silk scarf for outings.',
    imageUrl: '/src/assets/images/product_boutique_accessories_1796461325272.jpg',
    inStock: true,
    featured: true,
    isStarterPlaceholder: true,
  },
  // ==================== NATIVE WEARS SUB-CATEGORY (ONLY PLACE FOR ANKARA, ASO-OKE, LACE, SENATOR, AGBADA) ====================
  {
    id: 'starter-native-ankara-gowns-twopiece',
    name: 'Ankara Gowns, Ankara Two-Piece & Tailored Styles',
    category: 'Fashion - Bags, Clothes, Shoes and More',
    subCategory: 'Native Wears',
    sizes: 'S, M, L, XL, XXL (UK 8–18)',
    priceNgn: 28500,
    oldPriceNgn: 34000,
    description:
      'Tailored Ankara Styles featuring fit-and-flare Ankara Gowns and structured Ankara Two-Piece peplum trouser sets sewn with vibrant authentic wax prints.',
    imageUrl: '/src/assets/images/native_ankara_styles_1796470208599.jpg',
    inStock: true,
    featured: false,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-native-asooke-gown-wrapper-gele',
    name: 'Handwoven Aso-Oke Gown, Aso-Oke Wrapper & Auto-Gele',
    category: 'Fashion - Bags, Clothes, Shoes and More',
    subCategory: 'Native Wears',
    sizes: 'S, M, L, XL, XXL · Free-Size Gele',
    priceNgn: 65000,
    oldPriceNgn: 75000,
    description:
      'Authentic handwoven royal purple and champagne-gold Aso-Oke Gowns, Aso-Oke Wrappers (Iro & Buba), and sculpted matching Auto-Gele for weddings and celebrations.',
    imageUrl: '/src/assets/images/native_asooke_outfit_1796470209156.jpg',
    inStock: true,
    featured: false,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-native-lace-gown-blouse-wrapper',
    name: 'Beaded French Lace Gown & Lace Blouse & Wrapper',
    category: 'Fashion - Bags, Clothes, Shoes and More',
    subCategory: 'Native Wears',
    sizes: 'S, M, L, XL, XXL (UK 8–20)',
    priceNgn: 72000,
    oldPriceNgn: 85000,
    description:
      'Luxury tailored Cord Lace Gowns with subtle beadwork alongside classic champagne Lace Blouse & Wrapper sets crafted with breathable inner lining.',
    imageUrl: '/src/assets/images/native_lace_gown_1796470211390.jpg',
    inStock: true,
    featured: false,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-native-senator-men-women',
    name: 'Senator Wear Collection (Men Senator & Women Senator)',
    category: 'Fashion - Bags, Clothes, Shoes and More',
    subCategory: 'Native Wears',
    sizes: 'M, L, XL, XXL, 3XL',
    priceNgn: 38000,
    oldPriceNgn: 45000,
    description:
      'Crisply tailored Men Senator two-piece tunic & trousers and Women Senator pant suits in rich plum cashmere suiting with fine geometric neckline embroidery.',
    imageUrl: '/src/assets/images/native_senator_wear_1796470210750.jpg',
    inStock: true,
    featured: false,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-native-agbada-grand-boubou',
    name: 'Royal Men Agbada & Embroidered Grand Boubou',
    category: 'Fashion - Bags, Clothes, Shoes and More',
    subCategory: 'Native Wears',
    sizes: 'M, L, XL, XXL, 3XL · Free-Size Boubou',
    priceNgn: 85000,
    oldPriceNgn: 98000,
    description:
      'Majestic three-piece Men Agbada with matching Fila cap and metallic gold chest embroidery, paired with flowing royal Grand Boubou gowns for standout occasions.',
    imageUrl: '/src/assets/images/native_agbada_boubou_1796470211041.jpg',
    inStock: true,
    featured: false,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-native-kaftan-buba-sokoto-iro',
    name: 'Kaftan, Buba & Sokoto, and Brocade Iro & Buba',
    category: 'Fashion - Bags, Clothes, Shoes and More',
    subCategory: 'Native Wears',
    sizes: 'S, M, L, XL, XXL',
    priceNgn: 42000,
    oldPriceNgn: 49000,
    description:
      'Classic Nigerian Kaftan, Men Buba & Sokoto with bronze chest embroidery, and emerald-gold silk brocade Yoruba Iro & Buba tailored for comfort and heritage style.',
    imageUrl: '/src/assets/images/native_kaftan_irobuba_1796470210664.jpg',
    inStock: true,
    featured: false,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-native-other-nigerian-wears',
    name: 'Other Nigerian Native Wears: Purple Kaftan & Senator Heritage',
    category: 'Fashion - Bags, Clothes, Shoes and More',
    subCategory: 'Native Wears',
    sizes: 'S, M, L, XL, XXL',
    priceNgn: 55000,
    description:
      'Curated Other Nigerian Native Wears featuring royal purple gold-embroidered boubou dresses, Aso-Oke Auto-Gele pairings, and classic weekend native tunics.',
    imageUrl: '/src/assets/images/product_senator_gown_1796461324959.jpg',
    inStock: true,
    featured: false,
    isStarterPlaceholder: true,
  },
  // ==================== FOOD, GROCERY, TOILETRIES, AND MUCH MORE ====================
  {
    id: 'starter-food-rice-oil-bundle',
    name: 'Premium Parboiled Rice & Pure Groundnut Oil Combo',
    category: 'Food Items',
    priceNgn: 34000,
    description:
      'Clean stone-free Nigerian parboiled rice paired with pure cholesterol-free groundnut cooking oil, palm oil, and select pantry beans for family meals.',
    imageUrl: '/src/assets/images/cat_food_items_1796466400264.jpg',
    inStock: true,
    featured: true,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-grocery-family-pack',
    name: 'Everyday Family Grocery & Pantry Provisions Pack',
    category: 'Grocery',
    priceNgn: 21500,
    description:
      'Stock up at affordable prices with creamy milk tins, instant noodles, rich tomato paste, granulated sugar, tea, coffee, and daily cooking seasonings.',
    imageUrl: '/src/assets/images/cat_grocery_items_1796466399538.jpg',
    inStock: true,
    featured: true,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-toiletries-bath-care',
    name: 'Fresh Care Body Wash, Lotion & Bath Soap Bundle',
    category: 'Toiletries',
    priceNgn: 14800,
    description:
      'Complete personal care bundle featuring gentle moisturizing body wash, nourishing body lotion, fragrant bath soaps, and daily oral & tissue essentials.',
    imageUrl: '/src/assets/images/cat_toiletries_care_1796466401123.jpg',
    inStock: true,
    featured: false,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-variety-gift-hamper',
    name: 'Deluxe Purple Ribbon Gift Hamper & Variety Box',
    category: 'And Much More',
    priceNgn: 32000,
    description:
      'Thoughtfully curated variety hamper with insulated lunch bag, scented glass candle, classic timepiece gift box, and festive treats ready for gifting.',
    imageUrl: '/src/assets/images/cat_variety_more_1796466400895.jpg',
    inStock: true,
    featured: false,
    isStarterPlaceholder: true,
  },
];

export function formatNaira(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₦${new Intl.NumberFormat('en-NG').format(safe)}`;
}

export function buildWhatsAppOrderLink(message: string): string {
  return `https://wa.me/2349164030736?text=${encodeURIComponent(message)}`;
}
