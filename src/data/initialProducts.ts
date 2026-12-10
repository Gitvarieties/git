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

export const FAKE_STARTER_IDS = new Set<string>([
  'starter-household-vacuum-towel-set',
  'starter-fashion-handbags-shoes-set',
  'starter-fashion-cotton-tees-denim',
  'starter-fashion-chiffon-evening-gown',
  'starter-fashion-velvet-clutch-bags',
  'starter-fashion-everyday-tote-wear',
  'starter-native-ankara-gowns-twopiece',
  'starter-native-asooke-gown-wrapper-gele',
  'starter-native-lace-gown-blouse-wrapper',
  'starter-native-senator-men-women',
  'starter-native-agbada-grand-boubou',
  'starter-native-kaftan-buba-sokoto-iro',
  'starter-native-other-nigerian-wears',
  'starter-food-rice-oil-bundle',
  'starter-grocery-family-pack',
  'starter-toiletries-bath-care',
  'starter-variety-gift-hamper',
]);

export const FAKE_STARTER_NAMES = new Set<string>([
  'insulated stainless flask & plush towel home set',
  'structured leather handbag, sneakers & gold heels collection',
  'premium cotton t-shirts, denim jeans & casual blazer',
  'plum & champagne chiffon evening gown with heels',
  'royal velvet handbag clutch, shoes & accessories set',
  'classic everyday tote handbag & weekend boutique edit',
  'ankara gowns, ankara two-piece & tailored styles',
  'handwoven aso-oke gown, aso-oke wrapper & auto-gele',
  'beaded french lace gown & lace blouse & wrapper',
  'senator wear collection (men senator & women senator)',
  'royal men agbada & embroidered grand boubou',
  'kaftan, buba & sokoto, and brocade iro & buba',
  'other nigerian native wears: purple kaftan & senator heritage',
  'premium parboiled rice & pure groundnut oil combo',
  'everyday family grocery & pantry provisions pack',
  'fresh care body wash, lotion & bath soap bundle',
  'deluxe purple ribbon gift hamper & variety box',
]);

export function isFakeStarterProduct(product: {
  id?: string;
  name?: string;
  isStarterPlaceholder?: boolean;
}): boolean {
  if (product.isStarterPlaceholder) return true;
  const id = String(product.id ?? '').trim();
  if (id.startsWith('starter-') || FAKE_STARTER_IDS.has(id)) return true;
  const normalizedName = String(product.name ?? '').trim().toLowerCase();
  if (normalizedName && FAKE_STARTER_NAMES.has(normalizedName)) return true;
  return false;
}

// NEVER populate fake/sample products. Store starts empty until admin adds real products.
export const INITIAL_PRODUCTS: Product[] = [];

export function formatNaira(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₦${new Intl.NumberFormat('en-NG').format(safe)}`;
}

export function buildWhatsAppOrderLink(message: string): string {
  return `https://wa.me/2349164030736?text=${encodeURIComponent(message)}`;
}
