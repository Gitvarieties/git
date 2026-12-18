export type ProductCategory = string;

export type FashionSubCategory =
  | 'All Fashion'
  | 'Native Wears'
  | 'Bags, Shoes & Clothes';

export const FASHION_SUBCATEGORIES: Exclude<
  FashionSubCategory,
  'All Fashion'
>[] = ['Bags, Shoes & Clothes', 'Native Wears'];

export function isFashionCategoryName(category: string): boolean {
  return /fashion/i.test(category);
}

export type BeautySubCategory =
  | 'All Beauty'
  | 'Skin Care'
  | 'Makeup'
  | 'Hair Care';

export const BEAUTY_SUBCATEGORIES: Exclude<
  BeautySubCategory,
  'All Beauty'
>[] = ['Skin Care', 'Makeup', 'Hair Care'];

export function isBeautyCategoryName(category: string): boolean {
  return /beauty/i.test(category);
}

export const NATIVE_WEAR_KEYWORDS_REGEX =
  /\bankara\b|\bwax\b|aso[\s-]*oke|\bgele\b|\blace\b|\bsenator\b|\bagbada\b|\bboubou\b|\bkaftan\b|buba\s*&\s*sokoto|iro\s*&\s*buba|\biro\b|\bsokoto\b|native\s*wear/i;

export function isNativeWearProduct(
  product: Pick<Product, 'category' | 'subCategory' | 'name' | 'description'>
): boolean {
  if (product.subCategory?.trim().toLowerCase() === 'native wears') {
    return true;
  }
  return NATIVE_WEAR_KEYWORDS_REGEX.test(
    `${product.name} ${product.description}`
  );
}

export interface CategoryShowcaseItem {
  id?: string;
  category: ProductCategory;
  shortLabel: string;
  subtitle: string;
  imageUrl: string;
  sortOrder?: number;
}

export const DEFAULT_PRODUCT_CATEGORIES: ProductCategory[] = [
  'Household Essentials',
  'Fashion - Bags, Clothes, Shoes and More',
  'Food Items',
  'Grocery',
  'Toiletries',
  'Sports and Fitness',
  'Toys and Games',
  'And Much More',
];

export const PRODUCT_CATEGORIES = DEFAULT_PRODUCT_CATEGORIES;

export const DEFAULT_CATEGORY_SHOWCASE: CategoryShowcaseItem[] = [
  {
    id: 'cat-household-essentials',
    category: 'Household Essentials',
    shortLabel: 'Household Essentials',
    subtitle: 'Flasks, kitchenware, storage jars & home care',
    imageUrl: '/src/assets/images/cat_household_essentials_1796466399253.jpg',
    sortOrder: 0,
  },
  {
    id: 'cat-fashion',
    category: 'Fashion - Bags, Clothes, Shoes and More',
    shortLabel: 'Fashion',
    subtitle: 'Bags, handbags, sneakers, heels, clothes, T-shirts & gowns',
    imageUrl: '/src/assets/images/hero_variety_fashion_1796467349582.jpg',
    sortOrder: 1,
  },
  {
    id: 'cat-food-items',
    category: 'Food Items',
    shortLabel: 'Food Items',
    subtitle: 'Rice, groundnut oil, palm oil, beans & spices',
    imageUrl: '/src/assets/images/cat_food_items_1796466400264.jpg',
    sortOrder: 2,
  },
  {
    id: 'cat-grocery',
    category: 'Grocery',
    shortLabel: 'Grocery',
    subtitle: 'Milk, noodles, tomato paste, sugar & pantry provisions',
    imageUrl: '/src/assets/images/cat_grocery_items_1796466399538.jpg',
    sortOrder: 3,
  },
  {
    id: 'cat-toiletries',
    category: 'Toiletries',
    shortLabel: 'Toiletries',
    subtitle: 'Body wash, soaps, lotions, oral care & tissues',
    imageUrl: '/src/assets/images/cat_toiletries_care_1796466401123.jpg',
    sortOrder: 4,
  },
  {
    id: 'cat-sports-fitness',
    category: 'Sports and Fitness',
    shortLabel: 'Sports & Fitness',
    subtitle: 'Gym bottles, yoga mats, dumbbells, skipping ropes & fitness gear',
    imageUrl: '/src/assets/images/cat_sports_fitness_1796818029345.jpg',
    sortOrder: 5,
  },
  {
    id: 'cat-toys-games',
    category: 'Toys and Games',
    shortLabel: 'Toys & Games',
    subtitle: 'Board games, educational puzzles, plush toys & family fun',
    imageUrl: '/src/assets/images/cat_toys_games_1796818029448.jpg',
    sortOrder: 6,
  },
  {
    id: 'cat-and-much-more',
    category: 'And Much More',
    shortLabel: 'And Much More',
    subtitle: 'Gift hampers, accessories, home accents & bundles',
    imageUrl: '/src/assets/images/cat_variety_more_1796466400895.jpg',
    sortOrder: 7,
  },
];

export const CATEGORY_SHOWCASE = DEFAULT_CATEGORY_SHOWCASE;

export function getCategorySlug(category: string): string {
  return category
    .trim()
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function findCategoryBySlug(
  slug: string,
  items: CategoryShowcaseItem[] = DEFAULT_CATEGORY_SHOWCASE
): string | null {
  const clean = slug.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  if (!clean) return null;
  const fromShowcase = items.find((c) => getCategorySlug(c.category) === clean);
  if (fromShowcase) return fromShowcase.category;
  const fromDefaults = DEFAULT_CATEGORY_SHOWCASE.find(
    (c) => getCategorySlug(c.category) === clean
  );
  if (fromDefaults) return fromDefaults.category;
  if (clean === 'beauty') return 'Beauty';
  return null;
}

export interface ProductReview {
  id: string;
  author: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  subCategory?: string;
  sizes?: string;
  priceNgn: number;
  oldPriceNgn?: number;
  description: string;
  imageUrl: string;
  imageUrls?: string[];
  videoUrl?: string;
  inStock: boolean;
  stockQty?: number;
  featured: boolean;
  isStarterPlaceholder?: boolean;
  reviews?: ProductReview[];
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export type DeliveryLocation = string;

export interface DeliveryZoneOption {
  location: string;
  feeNgn: number;
  defaultState: string;
}

export const NATIONWIDE_DELIVERY_LOCATIONS: DeliveryZoneOption[] = [
  {
    location: 'Lagos - Abule Taylor / Abule Egba',
    feeNgn: 1500,
    defaultState: 'Lagos',
  },
  {
    location: 'Lagos - Mainland (Ikeja / Surulere / Yaba)',
    feeNgn: 3000,
    defaultState: 'Lagos',
  },
  {
    location: 'Lagos - Island (Lekki / Victoria Island / Ikoyi)',
    feeNgn: 4500,
    defaultState: 'Lagos',
  },
  {
    location: 'Ogun State',
    feeNgn: 4000,
    defaultState: 'Ogun',
  },
  {
    location: 'Oyo / Osun / Ondo / Ekiti',
    feeNgn: 5000,
    defaultState: 'Oyo',
  },
  {
    location: 'Abuja / Port Harcourt / Other States',
    feeNgn: 6000,
    defaultState: 'FCT Abuja',
  },
  {
    location: 'Pickup at Shop (8, Abiodun Aina, Abule Taylor)',
    feeNgn: 0,
    defaultState: 'Lagos',
  },
];

export interface StoreSettings {
  brandName: string;
  tagline: string;
  address: string;
  phones: string[];
  whatsappNumberDisplay: string;
  whatsappUrl: string;
  paymentMethod: string;
  accountNumber: string;
  accountName: string;
  bankName: string;
  paymentInstruction: string;
  facebookName: string;
  facebookUrl: string;
  tiktokHandles: string[];
  deliveryLocations: DeliveryZoneOption[];
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  brandName: 'Git Varieties and Essentials Store',
  tagline: 'Shop Smart, Live Better',
  address: '8, Abiodun Aina, Abule Taylor, Lagos State, Nigeria',
  phones: ['09164030736', '09075552097'],
  whatsappNumberDisplay: '09164030736',
  whatsappUrl: 'https://wa.me/2349164030736',
  paymentMethod: 'BANK TRANSFER',
  accountNumber: '5000723301',
  accountName: 'Git Varieties and Essentials Store',
  bankName: 'Moniepoint',
  paymentInstruction:
    'Transfer the exact total to this account, upload your payment receipt below, and tick "I have sent the money".',
  facebookName: 'Elizabeth Iyantan Matthew',
  facebookUrl:
    'https://www.facebook.com/search/top?q=Elizabeth%20Iyantan%20Matthew',
  tiktokHandles: ['@hightee841', '@mumcytee1'],
  deliveryLocations: NATIONWIDE_DELIVERY_LOCATIONS,
};

export type OrderStatus =
  | 'Awaiting Verification'
  | 'Paid'
  | 'Processing'
  | 'Shipped'
  | 'Ready for Pickup'
  | 'Delivered'
  | 'Cancelled'
  // Legacy aliases kept for backwards compatibility with older database rows:
  | 'Pending'
  | 'Confirmed'
  | 'Pending Verification'
  | 'Confirmed - Preparing for Delivery'
  | 'Payment Not Confirmed'
  | 'dispatched'
  | 'delivered'
  | 'cancelled';

export type OrderPipelineStage =
  | 'Awaiting Verification'
  | 'Paid'
  | 'Processing'
  | 'Shipped'
  | 'Ready for Pickup'
  | 'Delivered'
  | 'Cancelled';

export function normalizeOrderPipelineStage(
  status: OrderStatus | string | null | undefined
): OrderPipelineStage {
  const raw = String(status ?? '').trim().toLowerCase();
  if (raw === 'paid') return 'Paid';
  if (
    raw === 'processing' ||
    raw === 'confirmed' ||
    raw === 'confirmed - preparing for delivery'
  ) {
    return 'Processing';
  }
  if (raw === 'ready for pickup' || raw === 'ready_for_pickup') {
    return 'Ready for Pickup';
  }
  if (raw === 'shipped' || raw === 'dispatched') {
    return 'Shipped';
  }
  if (raw === 'delivered' || raw === 'completed') {
    return 'Delivered';
  }
  if (
    raw === 'cancelled' ||
    raw === 'canceled' ||
    raw === 'payment not confirmed'
  ) {
    return 'Cancelled';
  }
  return 'Awaiting Verification';
}

export interface BannersConfig {
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryButtonText: string;
  heroImageUrl: string;
  popupImageUrl: string;
  popupFallbackTitle: string;
  popupFallbackSubtitle: string;
  popupButtonText: string;
}

export interface PagesContentConfig {
  aboutHeroEyebrow: string;
  aboutHeading: string;
  aboutParagraph1: string;
  aboutParagraph2: string;
  contactHeading: string;
  contactIntro: string;
  contactWeekdayHours: string;
  contactSaturdayHours: string;
  privacyUpdatedLabel: string;
  privacyIntroNote: string;
  termsUpdatedLabel: string;
  shippingSubtitle: string;
  shippingReturnsNote: string;
}

export interface OrderItem {
  name: string;
  price: number;
  quantity: number;
  size?: string | null;
  color?: string | null;
  variant?: string | null;
  /** Backwards-compatible alias populated when reading legacy rows */
  priceNgn?: number;
}

export interface TrackedOrder {
  orderNumber: string;
  createdAt?: Date;
  customerName: string;
  status: OrderStatus | string;
  totalNgn: number;
  items: OrderItem[];
}

export function deriveOrderCodeFromId(orderId: string): string {
  const clean = String(orderId ?? '').trim();
  if (!clean) return 'GV-ORDER';
  if (/^(HOO|GV)-/i.test(clean)) return clean.toUpperCase();
  const alnum = clean.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
  return `GV-${alnum || 'ORDER'}`;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  state: string;
  city?: string;
  deliveryAddress: string;
  deliveryLocation: DeliveryLocation;
  deliveryNote: string;
  items: OrderItem[];
  subtotalNgn: number;
  deliveryFeeNgn: number;
  totalNgn: number;
  receiptUrl?: string;
  receiptDataUrl: string;
  receiptFileName: string;
  hasConfirmedTransfer: boolean;
  status: OrderStatus;
  adminSeen?: boolean;
  createdAt?: Date;
}

export interface UserProfile {
  uid: string;
  name: string;
  phone: string;
  email: string;
  createdAt?: Date;
}

export interface AdminCustomerRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  totalOrders: number;
  totalSpentNgn: number;
  lastOrderDate?: Date;
  state?: string;
  orders: Order[];
}

export interface LocalAccount {
  name: string;
  phone: string;
  email: string;
  password?: string;
}

export interface SavedItem {
  productId: string;
  name: string;
  category: ProductCategory;
  priceNgn: number;
  imageUrl: string;
}

export const ADMIN_EMAIL = 'gitvarieties@gmail.com';

export const STORE_PAYMENT = {
  method: 'BANK TRANSFER',
  accountNumber: '5000723301',
  accountName: 'Git Varieties and Essentials Store',
  bankName: 'Moniepoint',
  instruction:
    'Transfer the exact total to this account, upload your payment receipt below, and tick "I have sent the money".',
} as const;

export const STORE_CONTACT = {
  brandName: 'Git Varieties and Essentials Store',
  tagline: 'Shop Smart, Live Better',
  logoPath: '/assets/aistudio/IMG-20261203-WA8329_8f721739.jpg',
  welcomePopupImagePath: '/assets/aistudio/Welcome-popup_e45103f1.jpg',
  heroImagePath: '/assets/aistudio/New-homepage-design_bf13c1d2.jpg',
  address: '8, Abiodun Aina, Abule Taylor, Lagos State, Nigeria',
  phones: ['09164030736', '09075552097'],
  whatsappNumberDisplay: '09164030736',
  whatsappUrl: 'https://wa.me/2349164030736',
  facebookName: 'Elizabeth Iyantan Matthew',
  facebookUrl:
    'https://www.facebook.com/search/top?q=Elizabeth%20Iyantan%20Matthew',
  tiktokAccounts: [
    { handle: '@hightee841', url: 'https://www.tiktok.com/@hightee841' },
    { handle: '@mumcytee1', url: 'https://www.tiktok.com/@mumcytee1' },
  ],
  designerCredit:
    'This Website/App is designed by D.S Olusola +2348060428021',
} as const;

export function buildWhatsAppUrlFromDisplay(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return STORE_CONTACT.whatsappUrl;
  const normalized = digits.startsWith('0')
    ? `234${digits.slice(1)}`
    : digits.startsWith('234')
    ? digits
    : `234${digits}`;
  return `https://wa.me/${normalized}`;
}
