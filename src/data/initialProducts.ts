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
      'Keep drinks hot or cold all day with this durable double-wall stainless steel vacuum flask. The bundle includes soft absorbent cotton bath towels and airtight ceramic kitchen canisters. Built for busy Nigerian households seeking practical value and clean organization.',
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
      'Step out in confidence with deep plum and blush structured top-handle handbags built with sturdy zippers and roomy compartments. Each curated set pairs effortlessly with crisp athletic sneakers or metallic gold block heels. Ideal for office wear, weekend brunches, and special outings across Nigeria.',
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
      'Stay comfortable in warm weather with breathable 100% combed cotton crew-neck T-shirts in plum, crisp white, and deep navy. Styled alongside slim-fit stretch denim jeans and smart casual outerwear for effortless layering. Wash-resistant fabric retains its color and clean collar fit over time.',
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
      'Make a memorable entrance in this flowing pleated plum chiffon evening gown with an elegant draped champagne bodice. Lightweight lined chiffon drapes gracefully while keeping you cool through long receptions and dinners. Pair with metallic heels for a polished, ready-to-celebrate silhouette.',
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
      'Carry your essentials cleanly in a plush royal purple velvet handbag clutch accented with a polished gold chain strap. Complete the look with matching champagne pearl accessories and a silky printed neck scarf. Designed to elevate evening outfits, church wear, and weekend events.',
    imageUrl: '/src/assets/images/product_boutique_accessories_1796461325272.jpg',
    inStock: true,
    featured: true,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-fashion-everyday-tote-wear',
    name: 'Classic Everyday Tote Handbag & Weekend Boutique Edit',
    category: 'Fashion - Bags, Clothes, Shoes and More',
    subCategory: 'Bags, Shoes & Clothes',
    sizes: 'Medium Tote · UK 8–16 · EU 38–43',
    priceNgn: 31500,
    description:
      'Refresh your daily wardrobe with a versatile boutique handbag paired with breathable smart-casual separates and comfortable footwear. Neat stitching, reinforced handles, and easy-match neutral tones make every piece dependable for workdays and travel. Delivered securely nationwide from our Lagos store.',
    imageUrl: '/src/assets/images/hero_variety_fashion_1796467349582.jpg',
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
      'Explore tailored Ankara Styles featuring structured Ankara Gowns and smart Ankara Two-Piece peplum trouser sets. Crafted from vibrant 100% cotton wax prints with neat overlocked seams and flattering waistlines. Breathable and colorfast for church services, Fridays, and family gatherings.',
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
      'Celebrate Nigerian heritage in authentic handwoven royal purple and champagne-gold Aso-Oke Gowns and Wrapper sets. Each ensemble includes a pre-pleated matching Auto-Gele for effortless five-minute tying without stress. Ideal for traditional weddings, chieftaincy events, and milestone receptions.',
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
      'Turn heads at owambe celebrations in finely tailored Cord and French Lace Gowns or classic Lace Blouse and Wrapper sets. Detailed with subtle hand-placed beadwork and soft breathable inner cotton lining for all-day comfort. Delivered folded in protective garment packaging.',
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
      'Look sharp in crisply tailored Men Senator two-piece tunics and Women Senator pant suits made from rich plum cashmere suiting. Fine geometric neckline embroidery and structured collars keep the silhouette neat from morning to night. Great for corporate Fridays, ceremonies, and gifting.',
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
      'Command the room in this majestic three-piece Men Agbada set complete with inner tunic, tailored trousers, and matching Fila cap. Features rich metallic gold chest embroidery alongside flowing Grand Boubou gowns for standout celebrations. Heavyweight polished cotton drapes smoothly without creasing easily.',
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
      'Embrace timeless comfort in classic Nigerian Kaftan, Men Buba & Sokoto with bronze chest embroidery, and emerald-gold brocade Iro & Buba. Generous breathable tailoring makes every movement easy for naming ceremonies, religious festivities, and weekend visits. Carefully inspected before dispatch from Lagos.',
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
      'Discover curated Nigerian Native Wears featuring royal purple gold-embroidered boubou dresses, Aso-Oke Auto-Gele pairings, and relaxed weekend native tunics. Each piece blends traditional craftsmanship with modern comfort and crisp finishing. Ready to ship across all 36 states and FCT Abuja.',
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
      'Cook delicious family meals with clean, stone-free Nigerian parboiled rice that cooks fluffy without sticking. Paired with pure cholesterol-free groundnut cooking oil, rich red palm oil, and well-picked pantry beans. Hygienically sealed and packed for safe delivery straight to your doorstep.',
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
      'Save time and money on weekly market runs with our complete pantry provisions pack. Includes creamy milk tins, instant chicken noodles, thick tomato paste, granulated sugar, tea bags, and everyday cooking seasonings. Freshly stocked with long expiry dates for families, hostels, and offices.',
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
      'Stay fresh all day with gentle moisturizing body wash, non-greasy cocoa-enriched body lotion, and fragrant family bath soaps. Rounded out with toothpaste and soft tissue rolls so your bathroom stays well stocked. Mild formulas suit everyday use in warm Nigerian weather.',
    imageUrl: '/src/assets/images/cat_toiletries_care_1796466401123.jpg',
    inStock: true,
    featured: true,
    isStarterPlaceholder: true,
  },
  {
    id: 'starter-variety-gift-hamper',
    name: 'Deluxe Purple Ribbon Gift Hamper & Variety Box',
    category: 'And Much More',
    priceNgn: 32000,
    description:
      'Send a thoughtful surprise with our Deluxe Purple Ribbon Gift Hamper packed with an insulated lunch tote, scented glass candle, classic timepiece box, and treats. Presented in sturdy gift wrapping ready for birthdays, housewarmings, Appreciation Day, and corporate gifting. Fast dispatch available across Nigeria.',
    imageUrl: '/src/assets/images/cat_variety_more_1796466400895.jpg',
    inStock: true,
    featured: true,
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
