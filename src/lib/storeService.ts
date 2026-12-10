import { type User as SupabaseAuthUser } from '@supabase/supabase-js';
import { INITIAL_PRODUCTS } from '../data/initialProducts';
import {
  ADMIN_EMAIL,
  buildWhatsAppUrlFromDisplay,
  DEFAULT_CATEGORY_SHOWCASE,
  DEFAULT_STORE_SETTINGS,
  type CategoryShowcaseItem,
  type DeliveryLocation,
  type DeliveryZoneOption,
  type Order,
  type OrderItem,
  type OrderStatus,
  type Product,
  type ProductCategory,
  type ProductReview,
  type SavedItem,
  type StoreSettings,
  type UserProfile,
} from '../types';
import {
  getAllLocalOrders,
  getLocalAccounts,
  getLocalCategoriesOverride,
  getLocalCatalogOverride,
  getLocalSession,
  getLocalSettingsOverride,
  markLocalOrderSeen,
  saveLocalCatalogOverride,
  saveLocalCategoriesOverride,
  saveLocalOrderHistory,
  saveLocalSettingsOverride,
  signInLocalAccount,
  signOutLocalAccount,
  signUpLocalAccount,
  updateLocalAccountProfile,
  updateLocalOrderStatus,
} from './localAuth';
import { supabase } from './supabase';

export interface StoreUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  phone?: string;
}

export interface SupabaseSyncStatus {
  permissionDenied: boolean;
  lastError: string | null;
  tablesChecked: boolean;
  productCount: number | null;
  orderCount: number | null;
}

export const SUPABASE_STATUS_EVENT = 'git-varieties-supabase-status';

export const SUPABASE_SQL_SETUP_SNIPPET = `-- Run this in your Supabase Dashboard -> SQL Editor to allow storefront access to products & orders
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.products TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.orders TO anon, authenticated;

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read products" ON public.products;
CREATE POLICY "Public read products" ON public.products FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public write products" ON public.products;
CREATE POLICY "Public write products" ON public.products FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public access orders" ON public.orders;
CREATE POLICY "Public access orders" ON public.orders FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);`;

const PRODUCTS_CACHE_KEY = 'git_varieties_cache_products';
const PRODUCT_META_KEY = 'git_varieties_product_meta_v1';
const ORDER_META_KEY = 'git_varieties_order_meta_v1';
const CATEGORIES_CACHE_KEY = 'git_varieties_cache_categories';
const SETTINGS_CACHE_KEY = 'git_varieties_cache_settings';
const ADMIN_ORDERS_CACHE_KEY = 'git_varieties_cache_admin_orders';
const LOCAL_PROFILES_KEY = 'git_varieties_local_profiles';
const LOCAL_SAVED_KEY = 'git_varieties_saved';
const MIGRATION_FLAG_KEY = 'git_varieties_supabase_products_migrated_v1';

interface CacheEnvelope<T> {
  ts: number;
  data: T;
}

let currentSyncStatus: SupabaseSyncStatus = {
  permissionDenied: false,
  lastError: null,
  tablesChecked: false,
  productCount: null,
  orderCount: null,
};

let detectedProductColumnStyle: 'camel' | 'snake' | null = null;
let detectedOrderColumnStyle: 'camel' | 'snake' | null = null;
let currentStoreUserSnapshot: StoreUser | null = null;

function emitSyncStatus(patch: Partial<SupabaseSyncStatus>): void {
  currentSyncStatus = { ...currentSyncStatus, ...patch };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<SupabaseSyncStatus>(SUPABASE_STATUS_EVENT, {
        detail: currentSyncStatus,
      })
    );
  }
}

export function getSupabaseSyncStatus(): SupabaseSyncStatus {
  return currentSyncStatus;
}

function readCacheEnvelopeData<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T> | T;
    if (
      parsed &&
      typeof parsed === 'object' &&
      'data' in parsed &&
      'ts' in parsed
    ) {
      return (parsed as CacheEnvelope<T>).data;
    }
    return parsed as T;
  } catch {
    return null;
  }
}

function writeCacheEnvelopeData<T>(key: string, data: T): void {
  try {
    if (typeof window === 'undefined') return;
    const envelope: CacheEnvelope<T> = { ts: Date.now(), data };
    window.localStorage.setItem(key, JSON.stringify(envelope));
  } catch {
    // Ignore storage quota overflow
  }
}

function isPermissionDeniedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: unknown; status?: unknown };
  const code = String(record.code ?? '');
  const message = String(record.message ?? '');
  return (
    code === '42501' ||
    /permission denied|row-level security policy/i.test(message)
  );
}

function formatSupabaseError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const rec = err as { code?: unknown; message?: unknown; hint?: unknown };
    const code = String(rec.code ?? '');
    const msg = String(rec.message ?? '');
    if (code === '42501' || /permission denied/i.test(msg)) {
      return 'Supabase table permission denied (42501). Run the SQL permission grant in Supabase SQL Editor to enable live database sync.';
    }
    if (msg) return msg;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function isUuidString(val: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    val.trim()
  );
}

function deterministicUuidFromKey(input: string): string {
  if (isUuidString(input)) return input.toLowerCase();
  const h = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    for (let j = 0; j < 4; j++) {
      h[j] = Math.imul(h[j] ^ (code + j * 31), 0x01000193) >>> 0;
    }
  }
  const hex = h.map((n) => n.toString(16).padStart(8, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function generateSafeId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  const timePart = Date.now().toString(36);
  return `${prefix}-${timePart}-${randomPart}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function normalizeCategory(raw: unknown): ProductCategory {
  const value = String(raw ?? '').trim().slice(0, 80);
  return value || 'And Much More';
}

/* ======================== AUTHENTICATION (SUPABASE AUTH) ======================== */

function mapSupabaseUser(user: SupabaseAuthUser | null): StoreUser | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const email = (user.email ?? '').trim().toLowerCase();
  const displayName = String(
    meta.full_name ?? meta.name ?? (email ? email.split('@')[0] : 'Valued Customer')
  ).trim();
  const phone = typeof meta.phone === 'string' ? meta.phone : '';
  return {
    uid: user.id,
    email,
    displayName: displayName || 'Valued Customer',
    emailVerified: Boolean(user.email_confirmed_at || email === ADMIN_EMAIL),
    phone,
  };
}

export function getCurrentStoreUser(): StoreUser | null {
  return currentStoreUserSnapshot;
}

export function isVerifiedAdmin(user: StoreUser | null): boolean {
  return Boolean(
    user?.email && user.email.toLowerCase().trim() === ADMIN_EMAIL
  );
}

export function onAuthStateChange(
  callback: (user: StoreUser | null) => void
): () => void {
  let active = true;

  void supabase.auth
    .getSession()
    .then(({ data }) => {
      if (!active) return;
      const mapped = mapSupabaseUser(data.session?.user ?? null);
      if (mapped) {
        currentStoreUserSnapshot = mapped;
        callback(mapped);
        return;
      }
      const localSess = getLocalSession();
      if (localSess) {
        const localMapped: StoreUser = {
          uid: `local-${localSess.email.replace(/[^a-z0-9]/gi, '_')}`,
          email: localSess.email.trim().toLowerCase(),
          displayName: localSess.name,
          emailVerified: true,
          phone: localSess.phone,
        };
        currentStoreUserSnapshot = localMapped;
        callback(localMapped);
        return;
      }
      currentStoreUserSnapshot = null;
      callback(null);
    })
    .catch(() => {
      if (!active) return;
      currentStoreUserSnapshot = null;
      callback(null);
    });

  const { data: subscriptionWrapper } = supabase.auth.onAuthStateChange(
    (_event, session) => {
      if (!active) return;
      const mapped = mapSupabaseUser(session?.user ?? null);
      if (mapped) {
        currentStoreUserSnapshot = mapped;
        callback(mapped);
        return;
      }
      const localSess = getLocalSession();
      if (localSess) {
        const localMapped: StoreUser = {
          uid: `local-${localSess.email.replace(/[^a-z0-9]/gi, '_')}`,
          email: localSess.email.trim().toLowerCase(),
          displayName: localSess.name,
          emailVerified: true,
          phone: localSess.phone,
        };
        currentStoreUserSnapshot = localMapped;
        callback(localMapped);
        return;
      }
      currentStoreUserSnapshot = null;
      callback(null);
    }
  );

  return () => {
    active = false;
    subscriptionWrapper.subscription.unsubscribe();
  };
}

export async function signUpWithEmailPassword(input: {
  name: string;
  phone: string;
  email: string;
  password: string;
}): Promise<StoreUser> {
  const cleanName = input.name.trim().slice(0, 100);
  const cleanPhone = input.phone.trim().slice(0, 24);
  const normalizedEmail = input.email.trim().toLowerCase().slice(0, 150);

  if (cleanName.length < 2) {
    throw new Error('Please enter your Full Name.');
  }
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('Please enter a valid Email Address.');
  }
  if (input.password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  const { data, error } = await supabase.auth.signUp({
    email: normalizedEmail,
    password: input.password,
    options: {
      data: {
        full_name: cleanName,
        phone: cleanPhone,
      },
    },
  });

  if (error) {
    if (/already registered|already exists/i.test(error.message)) {
      throw new Error(
        'An account with this email already exists. Please Sign In instead.'
      );
    }
    throw new Error(error.message || 'Unable to create account right now.');
  }

  signUpLocalAccount({
    name: cleanName,
    phone: cleanPhone,
    email: normalizedEmail,
    password: input.password,
  });

  const mapped = mapSupabaseUser(data.user ?? null) ?? {
    uid: `local-${normalizedEmail.replace(/[^a-z0-9]/gi, '_')}`,
    email: normalizedEmail,
    displayName: cleanName,
    emailVerified: Boolean(data.session),
    phone: cleanPhone,
  };

  if (!data.session) {
    throw new Error(
      'Account created! Please check your email inbox to confirm your address, then Sign In.'
    );
  }

  currentStoreUserSnapshot = mapped;
  await saveUserProfile({
    uid: mapped.uid,
    name: cleanName,
    phone: cleanPhone,
    email: normalizedEmail,
  });
  return mapped;
}

export async function signInWithEmailPassword(
  emailInput: string,
  passwordInput: string
): Promise<StoreUser> {
  const normalizedEmail = emailInput.trim().toLowerCase().slice(0, 150);
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('Please enter a valid Email Address.');
  }
  if (!passwordInput) {
    throw new Error('Please enter your password.');
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password: passwordInput,
  });

  if (error) {
    if (/email not confirmed/i.test(error.message)) {
      throw new Error(
        'Please confirm your email via the link sent to your inbox, or turn off "Confirm email" in Supabase Authentication settings.'
      );
    }
    if (/network|fetch/i.test(error.message)) {
      const localAcc = signInLocalAccount(normalizedEmail, passwordInput);
      const localUser: StoreUser = {
        uid: `local-${localAcc.email.replace(/[^a-z0-9]/gi, '_')}`,
        email: localAcc.email,
        displayName: localAcc.name,
        emailVerified: true,
        phone: localAcc.phone,
      };
      currentStoreUserSnapshot = localUser;
      return localUser;
    }
    throw new Error(
      /invalid login credentials/i.test(error.message)
        ? 'Incorrect email or password. If you just switched to Supabase, tap Create Account to register this email.'
        : error.message
    );
  }

  const mapped = mapSupabaseUser(data.user);
  if (!mapped) {
    throw new Error('Sign in did not return a user session.');
  }
  currentStoreUserSnapshot = mapped;
  return mapped;
}

export async function sendPasswordReset(emailInput: string): Promise<void> {
  const normalizedEmail = emailInput.trim().toLowerCase().slice(0, 150);
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('Please enter your Email Address first.');
  }
  const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
    redirectTo:
      typeof window !== 'undefined' ? window.location.origin : undefined,
  });
  if (error) {
    throw new Error(error.message || 'Could not send password reset email.');
  }
}

export async function signInWithGoogleAccount(): Promise<StoreUser | null> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo:
        typeof window !== 'undefined' ? window.location.origin : undefined,
    },
  });
  if (error) {
    throw new Error(
      'Google sign-in is not enabled on Supabase Auth yet. Please sign in with Email & Password.'
    );
  }
  if (data?.url && typeof window !== 'undefined') {
    window.location.assign(data.url);
  }
  return currentStoreUserSnapshot;
}

export async function signOutAdmin(): Promise<void> {
  signOutLocalAccount();
  currentStoreUserSnapshot = null;
  await supabase.auth.signOut().catch(() => {
    // Ignore network signout failure
  });
}

/* ======================== PRODUCT SCHEMA & MAPPERS ======================== */

export interface ProductInput {
  name: string;
  category: ProductCategory;
  subCategory?: string | null;
  sizes?: string | null;
  priceNgn: number;
  oldPriceNgn?: number | null;
  description: string;
  imageUrl: string;
  imageUrls?: string[];
  inStock: boolean;
  stockQty?: number | null;
  featured: boolean;
}

function normalizeImageUrls(primaryUrl: string, gallery?: string[]): string[] {
  const combined = [
    ...(Array.isArray(gallery) ? gallery : []),
    primaryUrl,
  ]
    .map((u) => String(u ?? '').trim().slice(0, 750000))
    .filter((u) => u.length >= 1);
  const deduped: string[] = [];
  for (const url of combined) {
    if (!deduped.includes(url)) {
      deduped.push(url);
    }
    if (deduped.length >= 5) break;
  }
  return deduped;
}

function sanitizeProductInput(input: ProductInput): {
  name: string;
  category: ProductCategory;
  subCategory: string | null;
  sizes: string | null;
  priceNgn: number;
  oldPriceNgn: number | null;
  description: string;
  imageUrl: string;
  imageUrls: string[];
  inStock: boolean;
  stockQty: number | null;
  featured: boolean;
} {
  const name = input.name.trim().slice(0, 100);
  if (name.length < 2) {
    throw new Error('Product name must be at least 2 characters.');
  }
  const category = normalizeCategory(input.category);
  const subCategoryRaw = String(input.subCategory ?? '').trim().slice(0, 80);
  const subCategory = subCategoryRaw.length > 0 ? subCategoryRaw : null;
  const sizesRaw = String(input.sizes ?? '').trim().slice(0, 100);
  const sizes = sizesRaw.length > 0 ? sizesRaw : null;
  const priceNgn = Math.round(Number(input.priceNgn));
  if (!Number.isFinite(priceNgn) || priceNgn <= 0 || priceNgn > 50000000) {
    throw new Error('Price must be between ₦1 and ₦50,000,000.');
  }

  let oldPriceNgn: number | null = null;
  if (
    input.oldPriceNgn !== undefined &&
    input.oldPriceNgn !== null &&
    String(input.oldPriceNgn).trim() !== ''
  ) {
    const parsedOld = Math.round(Number(input.oldPriceNgn));
    if (Number.isFinite(parsedOld) && parsedOld > 0 && parsedOld <= 50000000) {
      oldPriceNgn = parsedOld;
    }
  }

  let stockQty: number | null = null;
  if (
    input.stockQty !== undefined &&
    input.stockQty !== null &&
    String(input.stockQty).trim() !== ''
  ) {
    const parsedStock = Math.round(Number(input.stockQty));
    if (Number.isFinite(parsedStock) && parsedStock >= 0 && parsedStock <= 100000) {
      stockQty = parsedStock;
    }
  }

  const description = input.description.trim().slice(0, 500);
  const imageUrls = normalizeImageUrls(input.imageUrl, input.imageUrls);
  if (imageUrls.length < 1) {
    throw new Error('Please upload a product picture or enter an image URL.');
  }
  const imageUrl = imageUrls[0];

  const resolvedInStock =
    stockQty !== null ? stockQty > 0 && Boolean(input.inStock) : Boolean(input.inStock);

  return {
    name,
    category,
    subCategory,
    sizes,
    priceNgn,
    oldPriceNgn,
    description,
    imageUrl,
    imageUrls,
    inStock: resolvedInStock,
    stockQty,
    featured: Boolean(input.featured),
  };
}

function parseProductReviews(raw: unknown): ProductReview[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === 'object'
    )
    .slice(0, 50)
    .map((item, idx) => ({
      id: String(item.id ?? `rev-${idx}`),
      author: String(item.author ?? 'Customer').slice(0, 80),
      rating: Math.min(5, Math.max(1, Math.round(Number(item.rating ?? 5)))),
      comment: String(item.comment ?? '').slice(0, 400),
      createdAt: String(item.createdAt ?? new Date().toISOString()),
    }))
    .filter((rev) => rev.comment.trim().length > 0);
}

function parseImageUrlsField(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((u) => String(u ?? '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((u) => String(u ?? '').trim()).filter(Boolean);
      }
    } catch {
      return raw ? [raw.trim()] : [];
    }
  }
  return [];
}

interface StoredProductMeta {
  subCategory?: string;
  sizes?: string;
  featured?: boolean;
  reviews?: ProductReview[];
  isStarterPlaceholder?: boolean;
}

function readProductMetaMap(): Record<string, StoredProductMeta> {
  try {
    if (typeof window === 'undefined') return {};
    const raw = window.localStorage.getItem(PRODUCT_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, StoredProductMeta>)
      : {};
  } catch {
    return {};
  }
}

function saveProductMetaEntry(
  id: string,
  name: string,
  meta: StoredProductMeta
): void {
  try {
    if (typeof window === 'undefined') return;
    const map = readProductMetaMap();
    const uuid = deterministicUuidFromKey(id);
    const nameKey = `name:${name.trim().toLowerCase()}`;
    const existing = map[id] ?? map[uuid] ?? map[nameKey] ?? {};
    const merged: StoredProductMeta = {
      ...existing,
      ...meta,
      reviews:
        meta.reviews !== undefined ? meta.reviews : existing.reviews,
    };
    map[id] = merged;
    map[uuid] = merged;
    map[nameKey] = merged;
    window.localStorage.setItem(PRODUCT_META_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota overflow
  }
}

function getStarterOrStoredProductMeta(
  id: string,
  name: string
): StoredProductMeta {
  const nameLower = name.trim().toLowerCase();
  const map = readProductMetaMap();
  const stored =
    map[id] ??
    map[deterministicUuidFromKey(id)] ??
    map[`name:${nameLower}`];

  const starterMatch = INITIAL_PRODUCTS.find(
    (p) =>
      p.id === id ||
      deterministicUuidFromKey(p.id) === id ||
      p.name.trim().toLowerCase() === nameLower
  );

  return {
    subCategory: stored?.subCategory ?? starterMatch?.subCategory,
    sizes: stored?.sizes ?? starterMatch?.sizes,
    featured:
      stored?.featured !== undefined
        ? stored.featured
        : starterMatch?.featured,
    reviews: stored?.reviews ?? starterMatch?.reviews,
    isStarterPlaceholder:
      stored?.isStarterPlaceholder ?? starterMatch?.isStarterPlaceholder,
  };
}

function mapProductRow(rawRow: Record<string, unknown>): Product {
  const embedded =
    rawRow.data && typeof rawRow.data === 'object'
      ? (rawRow.data as Record<string, unknown>)
      : {};
  const data = { ...embedded, ...rawRow };

  if ('priceNgn' in data || 'imageUrl' in data) {
    detectedProductColumnStyle = 'camel';
  } else if ('price_ngn' in data || 'image_url' in data) {
    detectedProductColumnStyle = 'snake';
  }

  const resolvedId = String(data.id ?? generateSafeId('prod'));
  const resolvedName = String(data.name ?? data.title ?? '');
  const metaFallback = getStarterOrStoredProductMeta(resolvedId, resolvedName);

  const rawOld = Number(
    data.oldPriceNgn ?? data.old_price_ngn ?? data.old_price ?? 0
  );
  const rawSub = String(
    data.subCategory ??
      data.sub_category ??
      data.subcategory ??
      metaFallback.subCategory ??
      ''
  ).trim();
  const rawSizes = String(data.sizes ?? metaFallback.sizes ?? '').trim();
  const stockCandidate = data.stockQty ?? data.stock_qty ?? data.stock;
  const rawStockQty =
    stockCandidate !== null &&
    stockCandidate !== undefined &&
    Number.isFinite(Number(stockCandidate)) &&
    Number(stockCandidate) >= 0
      ? Math.round(Number(stockCandidate))
      : undefined;

  const primaryUrl = String(
    data.imageUrl ?? data.image_url ?? data.image ?? ''
  ).trim();
  const rawGallery = parseImageUrlsField(
    data.imageUrls ?? data.image_urls ?? data.images
  );
  const parsedGallery = normalizeImageUrls(primaryUrl, rawGallery);
  const dbReviews = parseProductReviews(data.reviews);
  const reviews =
    dbReviews.length > 0 ? dbReviews : metaFallback.reviews ?? [];

  const activeFlag = data.inStock ?? data.in_stock ?? data.is_active ?? true;
  const resolvedInStock =
    rawStockQty === 0 ? false : Boolean(activeFlag);

  const resolvedFeatured =
    typeof data.featured === 'boolean'
      ? data.featured
      : Boolean(metaFallback.featured ?? false);

  return {
    id: resolvedId,
    name: resolvedName,
    category: normalizeCategory(data.category),
    subCategory: rawSub || undefined,
    sizes: rawSizes || undefined,
    priceNgn: Number(data.priceNgn ?? data.price_ngn ?? data.price ?? 0),
    oldPriceNgn: rawOld > 0 ? rawOld : undefined,
    description: String(data.description ?? ''),
    imageUrl: parsedGallery[0] || primaryUrl,
    imageUrls: parsedGallery.length > 0 ? parsedGallery : undefined,
    inStock: resolvedInStock,
    stockQty: rawStockQty,
    featured: resolvedFeatured,
    reviews: reviews.length > 0 ? reviews : undefined,
    isStarterPlaceholder: metaFallback.isStarterPlaceholder,
  };
}

function buildProductPayloads(
  id: string,
  sanitized: ReturnType<typeof sanitizeProductInput>
): Record<string, unknown>[] {
  const resolvedUuid = deterministicUuidFromKey(id);

  // Matches exact public.products table columns in Supabase:
  // id (uuid), name, price, old_price, category, description, image_url, images, stock, is_active
  const exactSupabasePayload: Record<string, unknown> = {
    id: resolvedUuid,
    name: sanitized.name,
    price: sanitized.priceNgn,
    old_price: sanitized.oldPriceNgn,
    category: sanitized.category,
    description: sanitized.description,
    image_url: sanitized.imageUrl,
    images: sanitized.imageUrls,
    stock: sanitized.stockQty ?? (sanitized.inStock ? 15 : 0),
    is_active: sanitized.inStock,
  };

  const snakePayload: Record<string, unknown> = {
    id: resolvedUuid,
    name: sanitized.name,
    category: sanitized.category,
    sub_category: sanitized.subCategory,
    sizes: sanitized.sizes,
    price_ngn: sanitized.priceNgn,
    old_price_ngn: sanitized.oldPriceNgn,
    description: sanitized.description,
    image_url: sanitized.imageUrl,
    image_urls: sanitized.imageUrls,
    in_stock: sanitized.inStock,
    stock_qty: sanitized.stockQty,
    featured: sanitized.featured,
    updated_at: new Date().toISOString(),
  };

  const camelPayload: Record<string, unknown> = {
    id: resolvedUuid,
    name: sanitized.name,
    category: sanitized.category,
    subCategory: sanitized.subCategory,
    sizes: sanitized.sizes,
    priceNgn: sanitized.priceNgn,
    oldPriceNgn: sanitized.oldPriceNgn,
    description: sanitized.description,
    imageUrl: sanitized.imageUrl,
    imageUrls: sanitized.imageUrls,
    inStock: sanitized.inStock,
    stockQty: sanitized.stockQty,
    featured: sanitized.featured,
    updatedAt: new Date().toISOString(),
  };

  return detectedProductColumnStyle === 'camel'
    ? [exactSupabasePayload, camelPayload, snakePayload]
    : [exactSupabasePayload, snakePayload, camelPayload];
}

function extractMissingColumnFromError(err: unknown): string | null {
  if (!err || typeof err !== 'object') return null;
  const rec = err as { code?: unknown; message?: unknown };
  const code = String(rec.code ?? '');
  const message = String(rec.message ?? '');
  if (code === 'PGRST204') {
    const match = message.match(/Could not find the '([^']+)' column/i);
    if (match?.[1]) return match[1];
  }
  if (code === '42703') {
    const match = message.match(/column "([^"]+)"/i);
    if (match?.[1]) return match[1];
  }
  return null;
}

function isInvalidUuidError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { code?: unknown; message?: unknown };
  return (
    String(rec.code ?? '') === '22P02' &&
    /uuid/i.test(String(rec.message ?? ''))
  );
}

function isInvalidIntegerIdError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { code?: unknown; message?: unknown };
  const code = String(rec.code ?? '');
  const msg = String(rec.message ?? '');
  return (
    (code === '22P02' && /bigint|integer|int4|int8|smallint/i.test(msg)) ||
    code === '428C9'
  );
}

async function adaptiveWriteRow(
  table: 'products' | 'orders',
  operation: 'upsert' | 'insert' | 'update',
  matchId: string | null,
  candidatePayloads: Record<string, unknown>[]
): Promise<Record<string, unknown> | null> {
  let lastError: unknown = null;

  for (const basePayload of candidatePayloads) {
    let working = { ...basePayload };
    let currentOp = operation;
    let currentMatchId = matchId;
    let usedUuidFallback = false;
    let strippedAutoId = false;

    for (let attempt = 0; attempt < 25; attempt++) {
      let queryBuilder;
      if (currentOp === 'upsert') {
        queryBuilder = supabase
          .from(table)
          .upsert(working, { onConflict: 'id' })
          .select()
          .maybeSingle();
      } else if (currentOp === 'insert') {
        queryBuilder = supabase
          .from(table)
          .insert(working)
          .select()
          .maybeSingle();
      } else {
        const updateBody = { ...working };
        delete updateBody.id;
        if (Object.keys(updateBody).length === 0) break;
        queryBuilder = supabase
          .from(table)
          .update(updateBody)
          .eq('id', currentMatchId ?? String(working.id ?? ''))
          .select()
          .maybeSingle();
      }

      const { data, error } = await queryBuilder;
      if (!error) {
        emitSyncStatus({ permissionDenied: false, lastError: null });
        return (data as Record<string, unknown> | null) ?? working;
      }

      lastError = error;

      if (isPermissionDeniedError(error)) {
        emitSyncStatus({
          permissionDenied: true,
          lastError: formatSupabaseError(error, 'Permission denied'),
        });
        throw error;
      }

      if (
        String((error as { code?: unknown }).code ?? '') === '42P10' &&
        currentOp === 'upsert'
      ) {
        currentOp = 'insert';
        continue;
      }

      if (isInvalidIntegerIdError(error) && !strippedAutoId) {
        strippedAutoId = true;
        const nextWorking = { ...working };
        delete nextWorking.id;
        working = nextWorking;
        if (currentOp === 'upsert') {
          currentOp = 'insert';
        }
        continue;
      }

      if (isInvalidUuidError(error) && !usedUuidFallback) {
        usedUuidFallback = true;
        if (working.id) {
          working = {
            ...working,
            id: deterministicUuidFromKey(String(working.id)),
          };
        }
        if (currentMatchId) {
          currentMatchId = deterministicUuidFromKey(currentMatchId);
        }
        continue;
      }

      const missingCol = extractMissingColumnFromError(error);
      if (missingCol && missingCol in working) {
        const nextWorking = { ...working };
        delete nextWorking[missingCol];
        working = nextWorking;
        if (Object.keys(working).length === 0) break;
        continue;
      }

      break;
    }
  }

  throw lastError ?? new Error(`Failed to write to ${table}.`);
}

/* ======================== CACHE-FIRST PRODUCTS & MIGRATION ======================== */

export function getSourceProductsForMigration(): Product[] {
  const localOverride = getLocalCatalogOverride();
  const legacyCached = readCacheEnvelopeData<Product[]>(PRODUCTS_CACHE_KEY);

  const primarySource =
    localOverride && localOverride.length > 0
      ? localOverride
      : legacyCached && legacyCached.length > 0
      ? legacyCached
      : [];

  if (primarySource.length === 0) {
    return INITIAL_PRODUCTS;
  }

  const seenIds = new Set(primarySource.map((p) => p.id));
  const seenNames = new Set(
    primarySource.map((p) => p.name.trim().toLowerCase())
  );
  const missingStarter = INITIAL_PRODUCTS.filter(
    (item) =>
      !seenIds.has(item.id) && !seenNames.has(item.name.trim().toLowerCase())
  );

  return [...primarySource, ...missingStarter];
}

export function getCachedCatalogProductsImmediate(): Product[] {
  return getSourceProductsForMigration();
}

function persistProductsToLocalCache(products: Product[]): void {
  writeCacheEnvelopeData(PRODUCTS_CACHE_KEY, products);
  saveLocalCatalogOverride(products);
}

export async function migrateCachedProductsToSupabase(
  explicitSource?: Product[]
): Promise<{ migratedCount: number; products: Product[] }> {
  const cachedSource = getSourceProductsForMigration();
  const sourceMap = new Map<string, Product>();
  for (const item of cachedSource) {
    sourceMap.set(item.name.trim().toLowerCase(), item);
  }
  if (explicitSource && explicitSource.length > 0) {
    for (const item of explicitSource) {
      sourceMap.set(item.name.trim().toLowerCase(), item);
    }
  }
  const source = Array.from(sourceMap.values());

  const { data: existingData, error: existingErr } = await supabase
    .from('products')
    .select('*');
  if (existingErr) {
    if (isPermissionDeniedError(existingErr)) {
      emitSyncStatus({
        permissionDenied: true,
        lastError: formatSupabaseError(existingErr, 'Permission denied'),
      });
    }
    throw new Error(
      formatSupabaseError(existingErr, 'Could not read Supabase products table.')
    );
  }

  const existingMapped = ((existingData ?? []) as Record<string, unknown>[]).map(
    mapProductRow
  );
  const existingById = new Map(existingMapped.map((p) => [p.id, p]));
  const existingByName = new Map(
    existingMapped.map((p) => [p.name.trim().toLowerCase(), p])
  );

  const migrated: Product[] = [];
  for (const item of source) {
    const sanitized = sanitizeProductInput({
      name: item.name,
      category: item.category,
      subCategory: item.subCategory ?? null,
      sizes: item.sizes ?? null,
      priceNgn: item.priceNgn,
      oldPriceNgn: item.oldPriceNgn ?? null,
      description: item.description,
      imageUrl: item.imageUrl,
      imageUrls: item.imageUrls,
      inStock: item.inStock,
      stockQty: item.stockQty ?? null,
      featured: item.featured,
    });

    const matchedExisting =
      existingById.get(item.id) ??
      existingById.get(deterministicUuidFromKey(item.id)) ??
      existingByName.get(item.name.trim().toLowerCase());

    const targetId =
      matchedExisting?.id ?? deterministicUuidFromKey(item.id);

    saveProductMetaEntry(targetId, sanitized.name, {
      subCategory: sanitized.subCategory ?? undefined,
      sizes: sanitized.sizes ?? undefined,
      featured: sanitized.featured,
      reviews: item.reviews,
      isStarterPlaceholder: item.isStarterPlaceholder,
    });

    const payloads = buildProductPayloads(targetId, sanitized);
    const savedRow = await adaptiveWriteRow(
      'products',
      matchedExisting ? 'update' : 'insert',
      targetId,
      payloads
    );
    if (savedRow) {
      migrated.push(mapProductRow(savedRow));
    } else {
      migrated.push({ ...item, id: targetId });
    }
  }

  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(MIGRATION_FLAG_KEY, '1');
    }
  } catch {
    // Ignore storage issues
  }

  persistProductsToLocalCache(migrated);
  emitSyncStatus({
    permissionDenied: false,
    lastError: null,
    tablesChecked: true,
    productCount: migrated.length,
  });

  return { migratedCount: migrated.length, products: migrated };
}

export async function fetchCatalogProducts(
  forceRefresh = false
): Promise<Product[]> {
  if (!forceRefresh) {
    const cached = readCacheEnvelopeData<Product[]>(PRODUCTS_CACHE_KEY);
    if (cached && cached.length > 0) {
      // Caller can still pass forceRefresh=true on initial background sync once
    }
  }

  const { data, error } = await supabase.from('products').select('*');
  if (error) {
    const permDenied = isPermissionDeniedError(error);
    emitSyncStatus({
      permissionDenied: permDenied,
      lastError: formatSupabaseError(error, 'Failed to load products from Supabase.'),
      tablesChecked: true,
    });
    return getCachedCatalogProductsImmediate();
  }

  const rows = (data ?? []) as Record<string, unknown>[];
  if (rows.length === 0) {
    const source = getSourceProductsForMigration();
    const alreadyMigrated =
      typeof window !== 'undefined' &&
      window.localStorage.getItem(MIGRATION_FLAG_KEY) === '1';

    if (!alreadyMigrated && source.length > 0) {
      try {
        const res = await migrateCachedProductsToSupabase(source);
        return res.products;
      } catch (migErr) {
        emitSyncStatus({
          permissionDenied: isPermissionDeniedError(migErr),
          lastError: formatSupabaseError(
            migErr,
            'Could not migrate cached products to Supabase.'
          ),
          tablesChecked: true,
        });
        return source;
      }
    }
    emitSyncStatus({
      permissionDenied: false,
      lastError: null,
      tablesChecked: true,
      productCount: 0,
    });
    return [];
  }

  const mapped = rows.map(mapProductRow);
  persistProductsToLocalCache(mapped);
  emitSyncStatus({
    permissionDenied: false,
    lastError: null,
    tablesChecked: true,
    productCount: mapped.length,
  });
  return mapped;
}

export async function addProductReviewInStore(
  productId: string,
  reviewInput: { author: string; rating: number; comment: string },
  existingReviews: ProductReview[] = []
): Promise<ProductReview[]> {
  const safeId = productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const author = reviewInput.author.trim().slice(0, 80) || 'Verified Shopper';
  const rating = Math.min(5, Math.max(1, Math.round(reviewInput.rating)));
  const comment = reviewInput.comment.trim().slice(0, 400);
  if (comment.length < 2) {
    throw new Error('Please write a short review comment.');
  }

  const newReview: ProductReview = {
    id: generateSafeId('rev'),
    author,
    rating,
    comment,
    createdAt: new Date().toISOString(),
  };

  const nextReviews = [newReview, ...existingReviews].slice(0, 50);
  const currentCached = getCachedCatalogProductsImmediate();
  const targetProd = currentCached.find(
    (p) => p.id === safeId || deterministicUuidFromKey(p.id) === safeId
  );

  saveProductMetaEntry(safeId, targetProd?.name ?? '', {
    reviews: nextReviews,
  });

  await adaptiveWriteRow('products', 'update', safeId, [
    { reviews: nextReviews, updated_at: new Date().toISOString() },
    { reviews: nextReviews, updatedAt: new Date().toISOString() },
  ]).catch(() => {
    // Reviews are saved locally when products table omits a reviews column
  });

  persistProductsToLocalCache(
    currentCached.map((p) =>
      p.id === safeId || deterministicUuidFromKey(p.id) === safeId
        ? { ...p, reviews: nextReviews }
        : p
    )
  );
  return nextReviews;
}

export async function createProductInStore(input: ProductInput): Promise<Product> {
  const sanitized = sanitizeProductInput(input);
  const rawId = generateSafeId('prod');
  const uuidId = deterministicUuidFromKey(rawId);

  saveProductMetaEntry(uuidId, sanitized.name, {
    subCategory: sanitized.subCategory ?? undefined,
    sizes: sanitized.sizes ?? undefined,
    featured: sanitized.featured,
  });

  const payloads = buildProductPayloads(uuidId, sanitized);
  const saved = await adaptiveWriteRow('products', 'insert', uuidId, payloads);
  const created: Product = saved
    ? mapProductRow(saved)
    : {
        id: uuidId,
        name: sanitized.name,
        category: sanitized.category,
        subCategory: sanitized.subCategory ?? undefined,
        sizes: sanitized.sizes ?? undefined,
        priceNgn: sanitized.priceNgn,
        oldPriceNgn: sanitized.oldPriceNgn ?? undefined,
        description: sanitized.description,
        imageUrl: sanitized.imageUrl,
        imageUrls: sanitized.imageUrls,
        inStock: sanitized.inStock,
        stockQty: sanitized.stockQty ?? undefined,
        featured: sanitized.featured,
      };

  const currentCached = getCachedCatalogProductsImmediate();
  persistProductsToLocalCache([
    created,
    ...currentCached.filter((p) => p.id !== created.id),
  ]);
  return created;
}

export async function updateProductInStore(
  productId: string,
  input: ProductInput
): Promise<Product> {
  const sanitized = sanitizeProductInput(input);
  const safeId = productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const uuidId = isUuidString(safeId) ? safeId : deterministicUuidFromKey(safeId);

  saveProductMetaEntry(uuidId, sanitized.name, {
    subCategory: sanitized.subCategory ?? undefined,
    sizes: sanitized.sizes ?? undefined,
    featured: sanitized.featured,
  });

  const payloads = buildProductPayloads(uuidId, sanitized);
  const saved = await adaptiveWriteRow('products', 'update', safeId, payloads);

  const updated: Product = saved
    ? mapProductRow(saved)
    : {
        id: uuidId,
        name: sanitized.name,
        category: sanitized.category,
        subCategory: sanitized.subCategory ?? undefined,
        sizes: sanitized.sizes ?? undefined,
        priceNgn: sanitized.priceNgn,
        oldPriceNgn: sanitized.oldPriceNgn ?? undefined,
        description: sanitized.description,
        imageUrl: sanitized.imageUrl,
        imageUrls: sanitized.imageUrls,
        inStock: sanitized.inStock,
        stockQty: sanitized.stockQty ?? undefined,
        featured: sanitized.featured,
      };

  const currentCached = getCachedCatalogProductsImmediate();
  persistProductsToLocalCache(
    currentCached.map((p) =>
      p.id === safeId || p.id === uuidId ? updated : p
    )
  );
  return updated;
}

export async function deleteProductFromStore(productId: string): Promise<void> {
  const safeId = productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  let { error } = await supabase.from('products').delete().eq('id', safeId);
  if (error && isInvalidUuidError(error)) {
    const res = await supabase
      .from('products')
      .delete()
      .eq('id', deterministicUuidFromKey(safeId));
    error = res.error;
  }
  if (error) {
    if (isPermissionDeniedError(error)) {
      emitSyncStatus({
        permissionDenied: true,
        lastError: formatSupabaseError(error, 'Permission denied'),
      });
    }
    throw new Error(formatSupabaseError(error, 'Failed to delete product.'));
  }

  const currentCached = getCachedCatalogProductsImmediate();
  persistProductsToLocalCache(
    currentCached.filter(
      (p) => p.id !== safeId && p.id !== deterministicUuidFromKey(safeId)
    )
  );
}

/* ======================== CATEGORIES (LOCAL + DEFAULT 8) ======================== */

export async function fetchStoreCategories(
  _forceRefresh = false
): Promise<CategoryShowcaseItem[]> {
  const localCats = getLocalCategoriesOverride();
  if (localCats && localCats.length > 0) return localCats;
  const cached = readCacheEnvelopeData<CategoryShowcaseItem[]>(CATEGORIES_CACHE_KEY);
  if (cached && cached.length > 0) return cached;
  return DEFAULT_CATEGORY_SHOWCASE;
}

export async function upsertCategoryInStore(
  cat: CategoryShowcaseItem,
  isNew: boolean
): Promise<CategoryShowcaseItem> {
  const id = isNew
    ? generateSafeId('cat')
    : (cat.id || generateSafeId('cat'))
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 128);
  const category = cat.category.trim().slice(0, 80);
  if (!category) throw new Error('Category name is required.');
  const saved: CategoryShowcaseItem = {
    id,
    category,
    shortLabel: (cat.shortLabel || category).trim().slice(0, 60),
    subtitle: cat.subtitle.trim().slice(0, 200),
    imageUrl: (cat.imageUrl || DEFAULT_CATEGORY_SHOWCASE[0].imageUrl)
      .trim()
      .slice(0, 750000),
    sortOrder: typeof cat.sortOrder === 'number' ? cat.sortOrder : 0,
  };

  const current = await fetchStoreCategories();
  const next = isNew
    ? [...current, saved]
    : current.map((c) => ((c.id || c.category) === id ? saved : c));
  saveLocalCategoriesOverride(next);
  writeCacheEnvelopeData(CATEGORIES_CACHE_KEY, next);
  return saved;
}

export async function deleteCategoryFromStore(categoryId: string): Promise<void> {
  const safeId = categoryId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const current = await fetchStoreCategories();
  const next = current.filter((c) => (c.id || c.category) !== safeId);
  saveLocalCategoriesOverride(next);
  writeCacheEnvelopeData(CATEGORIES_CACHE_KEY, next);
}

export async function renameCategoryInProductsInStore(
  oldCategory: string,
  newCategory: string
): Promise<void> {
  const cleanNew = newCategory.trim().slice(0, 80);
  const { error } = await supabase
    .from('products')
    .update({ category: cleanNew })
    .eq('category', oldCategory);
  if (error && !isPermissionDeniedError(error)) {
    throw new Error(formatSupabaseError(error, 'Failed to rename category.'));
  }
  const currentCached = getCachedCatalogProductsImmediate();
  persistProductsToLocalCache(
    currentCached.map((p) =>
      p.category === oldCategory ? { ...p, category: cleanNew } : p
    )
  );
}

/* ======================== STORE SETTINGS ======================== */

export async function fetchStoreSettings(
  _forceRefresh = false
): Promise<StoreSettings | null> {
  const local = getLocalSettingsOverride();
  if (local) return local;
  const cached = readCacheEnvelopeData<StoreSettings>(SETTINGS_CACHE_KEY);
  return cached ?? DEFAULT_STORE_SETTINGS;
}

export async function saveStoreSettingsToStore(
  input: StoreSettings
): Promise<StoreSettings> {
  const cleanPhones = input.phones
    .map((p) => p.trim().slice(0, 30))
    .filter(Boolean)
    .slice(0, 5);
  if (cleanPhones.length === 0) {
    throw new Error('Please enter at least one store phone number.');
  }

  const cleanTiktok = input.tiktokHandles
    .map((t) => t.trim().slice(0, 50))
    .filter(Boolean)
    .slice(0, 5);
  if (cleanTiktok.length === 0) {
    cleanTiktok.push('@hightee841');
  }

  const cleanZones: DeliveryZoneOption[] = input.deliveryLocations
    .map((z) => ({
      location: z.location.trim().slice(0, 120),
      feeNgn: Math.max(0, Math.min(500000, Math.round(Number(z.feeNgn) || 0))),
      defaultState: (z.defaultState || 'Lagos').trim().slice(0, 60),
    }))
    .filter((z) => z.location.length >= 2)
    .slice(0, 40);
  if (cleanZones.length === 0) {
    throw new Error('Please keep at least one delivery location.');
  }

  const whatsappNumberDisplay =
    input.whatsappNumberDisplay.trim().slice(0, 30) || cleanPhones[0];
  const normalized: StoreSettings = {
    brandName:
      input.brandName.trim().slice(0, 120) || DEFAULT_STORE_SETTINGS.brandName,
    tagline:
      input.tagline.trim().slice(0, 120) || DEFAULT_STORE_SETTINGS.tagline,
    address:
      input.address.trim().slice(0, 250) || DEFAULT_STORE_SETTINGS.address,
    phones: cleanPhones,
    whatsappNumberDisplay,
    whatsappUrl: buildWhatsAppUrlFromDisplay(whatsappNumberDisplay),
    paymentMethod: input.paymentMethod.trim().slice(0, 60) || 'BANK TRANSFER',
    accountNumber:
      input.accountNumber.trim().slice(0, 30) ||
      DEFAULT_STORE_SETTINGS.accountNumber,
    accountName:
      input.accountName.trim().slice(0, 120) ||
      DEFAULT_STORE_SETTINGS.accountName,
    bankName:
      input.bankName.trim().slice(0, 80) || DEFAULT_STORE_SETTINGS.bankName,
    paymentInstruction:
      input.paymentInstruction.trim().slice(0, 300) ||
      DEFAULT_STORE_SETTINGS.paymentInstruction,
    facebookName:
      input.facebookName.trim().slice(0, 120) ||
      DEFAULT_STORE_SETTINGS.facebookName,
    facebookUrl:
      input.facebookUrl.trim().slice(0, 300) ||
      DEFAULT_STORE_SETTINGS.facebookUrl,
    tiktokHandles: cleanTiktok,
    deliveryLocations: cleanZones,
  };

  saveLocalSettingsOverride(normalized);
  writeCacheEnvelopeData(SETTINGS_CACHE_KEY, normalized);
  return normalized;
}

/* ======================== ORDERS (SUPABASE) ======================== */

export interface CreateOrderInput {
  customerName: string;
  customerPhone: string;
  state: string;
  deliveryAddress: string;
  deliveryLocation: DeliveryLocation;
  deliveryNote: string;
  items: OrderItem[];
  subtotalNgn: number;
  deliveryFeeNgn: number;
  receiptDataUrl: string;
  receiptFileName: string;
  hasConfirmedTransfer: boolean;
}

interface StoredOrderMeta {
  orderNumber?: string;
  customerId?: string;
  customerEmail?: string;
  state?: string;
  deliveryAddress?: string;
  deliveryLocation?: string;
  deliveryNote?: string;
  subtotalNgn?: number;
  deliveryFeeNgn?: number;
  receiptDataUrl?: string;
  receiptFileName?: string;
  hasConfirmedTransfer?: boolean;
  adminSeen?: boolean;
}

function readOrderMetaMap(): Record<string, StoredOrderMeta> {
  try {
    if (typeof window === 'undefined') return {};
    const raw = window.localStorage.getItem(ORDER_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, StoredOrderMeta>)
      : {};
  } catch {
    return {};
  }
}

function saveOrderMetaEntry(id: string, meta: StoredOrderMeta): void {
  try {
    if (typeof window === 'undefined') return;
    const map = readOrderMetaMap();
    const uuid = deterministicUuidFromKey(id);
    map[id] = { ...(map[id] ?? {}), ...meta };
    map[uuid] = { ...(map[uuid] ?? {}), ...meta };
    window.localStorage.setItem(ORDER_META_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota overflow
  }
}

function mapOrderRow(rawRow: Record<string, unknown>): Order {
  const embedded =
    rawRow.data && typeof rawRow.data === 'object'
      ? (rawRow.data as Record<string, unknown>)
      : {};
  const data = { ...embedded, ...rawRow };

  if ('orderNumber' in data || 'customerName' in data) {
    detectedOrderColumnStyle = 'camel';
  } else if ('order_number' in data || 'customer_name' in data) {
    detectedOrderColumnStyle = 'snake';
  }

  let parsedItems: OrderItem[] = [];
  const rawItems = data.items;
  if (Array.isArray(rawItems)) {
    parsedItems = rawItems as OrderItem[];
  } else if (typeof rawItems === 'string') {
    try {
      const p = JSON.parse(rawItems);
      if (Array.isArray(p)) parsedItems = p as OrderItem[];
    } catch {
      parsedItems = [];
    }
  }

  const orderId = String(data.id ?? generateSafeId('ord'));
  const orderMeta =
    readOrderMetaMap()[orderId] ??
    readOrderMetaMap()[deterministicUuidFromKey(orderId)];

  const createdRaw = data.createdAt ?? data.created_at;
  const createdAt =
    createdRaw && !Number.isNaN(Date.parse(String(createdRaw)))
      ? new Date(String(createdRaw))
      : undefined;

  const rawAdminSeen = data.adminSeen ?? data.admin_seen ?? orderMeta?.adminSeen;
  const totalNgn = Number(data.totalNgn ?? data.total_ngn ?? data.total ?? 0);
  const itemsSubtotal = parsedItems.reduce(
    (sum, it) => sum + Number(it.priceNgn || 0) * Math.max(1, Number(it.quantity || 1)),
    0
  );
  const subtotalNgn =
    Number(
      data.subtotalNgn ??
        data.subtotal_ngn ??
        data.subtotal ??
        orderMeta?.subtotalNgn ??
        0
    ) || itemsSubtotal;
  const deliveryFeeNgn =
    Number(
      data.deliveryFeeNgn ??
        data.delivery_fee_ngn ??
        data.delivery_fee ??
        orderMeta?.deliveryFeeNgn ??
        0
    ) || Math.max(0, totalNgn - subtotalNgn);

  const fallbackOrderNum = `GV-${orderId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'ORDER'}`;

  return {
    id: orderId,
    orderNumber: String(
      data.orderNumber ??
        data.order_number ??
        orderMeta?.orderNumber ??
        fallbackOrderNum
    ),
    customerId: String(
      data.customerId ?? data.customer_id ?? orderMeta?.customerId ?? ''
    ),
    customerName: String(
      data.customerName ?? data.customer_name ?? data.name ?? ''
    ),
    customerPhone: String(
      data.customerPhone ?? data.customer_phone ?? data.phone ?? ''
    ),
    customerEmail: data.customerEmail
      ? String(data.customerEmail)
      : data.customer_email
      ? String(data.customer_email)
      : orderMeta?.customerEmail,
    state: String(data.state ?? orderMeta?.state ?? 'Lagos'),
    deliveryAddress: String(
      data.deliveryAddress ??
        data.delivery_address ??
        data.customer_address ??
        data.address ??
        orderMeta?.deliveryAddress ??
        ''
    ),
    deliveryLocation: String(
      data.deliveryLocation ??
        data.delivery_location ??
        data.lagosZone ??
        orderMeta?.deliveryLocation ??
        'Lagos - Mainland (Ikeja / Surulere / Yaba)'
    ),
    deliveryNote: String(
      data.deliveryNote ??
        data.delivery_note ??
        data.note ??
        orderMeta?.deliveryNote ??
        ''
    ),
    items: parsedItems,
    subtotalNgn,
    deliveryFeeNgn,
    totalNgn,
    receiptDataUrl: String(
      data.receiptDataUrl ??
        data.receipt_data_url ??
        data.receipt_url ??
        orderMeta?.receiptDataUrl ??
        ''
    ),
    receiptFileName: String(
      data.receiptFileName ??
        data.receipt_file_name ??
        orderMeta?.receiptFileName ??
        ''
    ),
    hasConfirmedTransfer: Boolean(
      data.hasConfirmedTransfer ??
        data.has_confirmed_transfer ??
        orderMeta?.hasConfirmedTransfer ??
        true
    ),
    status: (data.status as OrderStatus) ?? 'Pending',
    adminSeen: typeof rawAdminSeen === 'boolean' ? rawAdminSeen : undefined,
    createdAt,
  };
}

export async function submitCustomerOrder(
  input: CreateOrderInput
): Promise<Order> {
  const customerName = input.customerName.trim().slice(0, 100);
  if (customerName.length < 2) {
    throw new Error('Please enter your full name.');
  }
  const customerPhone = input.customerPhone.trim().slice(0, 24);
  if (!/^[0-9+\-\s()]{7,24}$/.test(customerPhone)) {
    throw new Error('Please enter a valid Nigerian phone number.');
  }
  const state = input.state.trim().slice(0, 60);
  if (state.length < 2) {
    throw new Error('Please enter your delivery state.');
  }
  const deliveryAddress = input.deliveryAddress.trim().slice(0, 250);
  if (deliveryAddress.length < 5) {
    throw new Error('Please enter your delivery address.');
  }
  const deliveryNote = input.deliveryNote.trim().slice(0, 300);

  const receiptDataUrl = input.receiptDataUrl.trim();
  const receiptFileName = input.receiptFileName.trim().slice(0, 200);
  if (receiptDataUrl.length < 10 || !receiptFileName) {
    throw new Error('Please upload your payment receipt (image or PDF).');
  }
  if (receiptDataUrl.length > 750000) {
    throw new Error(
      'Receipt file is too large. Please upload a clearer screenshot or smaller PDF.'
    );
  }
  if (!input.hasConfirmedTransfer) {
    throw new Error('Please tick "I have sent the money" to place your order.');
  }

  const items: OrderItem[] = input.items.slice(0, 30).map((item) => ({
    productId:
      item.productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'item',
    name: item.name.trim().slice(0, 100),
    priceNgn: Math.max(1, Math.round(item.priceNgn)),
    quantity: Math.min(99, Math.max(1, Math.round(item.quantity))),
    imageUrl: item.imageUrl.trim().slice(0, 750000),
  }));

  if (items.length === 0) {
    throw new Error('Your cart is empty.');
  }

  const subtotalNgn = items.reduce(
    (sum, item) => sum + item.priceNgn * item.quantity,
    0
  );
  const deliveryFeeNgn = Math.max(0, Math.round(input.deliveryFeeNgn));
  const totalNgn = subtotalNgn + deliveryFeeNgn;

  const customerId = currentStoreUserSnapshot?.uid ?? '';
  const customerEmail = currentStoreUserSnapshot?.email ?? '';
  const rawOrderId = generateSafeId('ord');
  const orderId = deterministicUuidFromKey(rawOrderId);
  const shortCode = Math.floor(1000 + Math.random() * 9000);
  const orderNumber = `GV-${shortCode}`;
  const nowIso = new Date().toISOString();
  const cleanLocation = input.deliveryLocation.trim().slice(0, 120);
  const fullAddress = `${deliveryAddress} — ${cleanLocation} (${state})`;

  saveOrderMetaEntry(orderId, {
    orderNumber,
    customerId,
    customerEmail,
    state,
    deliveryAddress,
    deliveryLocation: cleanLocation,
    deliveryNote,
    subtotalNgn,
    deliveryFeeNgn,
    receiptDataUrl,
    receiptFileName,
    hasConfirmedTransfer: true,
    adminSeen: false,
  });

  // Matches exact public.orders table columns in Supabase:
  // id (uuid), customer_name, customer_phone, customer_address, items, total, payment_method, status, created_at
  const exactSupabaseOrderPayload: Record<string, unknown> = {
    id: orderId,
    customer_name: customerName,
    customer_phone: customerPhone,
    customer_address: fullAddress,
    items,
    total: totalNgn,
    payment_method: 'Bank Transfer',
    status: 'Pending',
    created_at: nowIso,
  };

  const snakePayload: Record<string, unknown> = {
    id: orderId,
    order_number: orderNumber,
    customer_id: customerId,
    customer_email: customerEmail,
    customer_name: customerName,
    customer_phone: customerPhone,
    state,
    delivery_address: deliveryAddress,
    delivery_location: cleanLocation,
    delivery_note: deliveryNote,
    items,
    subtotal_ngn: subtotalNgn,
    delivery_fee_ngn: deliveryFeeNgn,
    total_ngn: totalNgn,
    receipt_data_url: receiptDataUrl,
    receipt_file_name: receiptFileName,
    has_confirmed_transfer: true,
    status: 'Pending',
    admin_seen: false,
    created_at: nowIso,
  };

  const camelPayload: Record<string, unknown> = {
    id: orderId,
    orderNumber,
    customerId,
    customerEmail,
    customerName,
    customerPhone,
    state,
    deliveryAddress,
    deliveryLocation: cleanLocation,
    deliveryNote,
    items,
    subtotalNgn,
    deliveryFeeNgn,
    totalNgn,
    receiptDataUrl,
    receiptFileName,
    hasConfirmedTransfer: true,
    status: 'Pending',
    adminSeen: false,
    createdAt: nowIso,
  };

  const payloads =
    detectedOrderColumnStyle === 'camel'
      ? [exactSupabaseOrderPayload, camelPayload, snakePayload]
      : [exactSupabaseOrderPayload, snakePayload, camelPayload];

  const fallbackOrder: Order = {
    id: orderId,
    orderNumber,
    customerId,
    customerEmail,
    customerName,
    customerPhone,
    state,
    deliveryAddress,
    deliveryLocation: input.deliveryLocation,
    deliveryNote,
    items,
    subtotalNgn,
    deliveryFeeNgn,
    totalNgn,
    receiptDataUrl,
    receiptFileName,
    hasConfirmedTransfer: true,
    status: 'Pending',
    adminSeen: false,
    createdAt: new Date(nowIso),
  };

  try {
    const saved = await adaptiveWriteRow('orders', 'insert', orderId, payloads);
    const mapped = saved ? mapOrderRow(saved) : fallbackOrder;
    saveLocalOrderHistory(mapped, customerEmail);
    return mapped;
  } catch (error) {
    // Still preserve order locally so customer checkout never fails silently if Supabase blocks writes
    saveLocalOrderHistory(fallbackOrder, customerEmail);
    if (isPermissionDeniedError(error)) {
      return fallbackOrder;
    }
    throw new Error(formatSupabaseError(error, 'Could not place order.'));
  }
}

export async function fetchAllOrders(_forceRefresh = false): Promise<Order[]> {
  const { data, error } = await supabase.from('orders').select('*');
  if (error) {
    emitSyncStatus({
      permissionDenied: isPermissionDeniedError(error),
      lastError: formatSupabaseError(error, 'Failed to fetch orders from Supabase.'),
      tablesChecked: true,
    });
    const cached = readCacheEnvelopeData<Order[]>(ADMIN_ORDERS_CACHE_KEY);
    if (cached && cached.length > 0) {
      return cached.map((o) => ({
        ...o,
        createdAt: o.createdAt ? new Date(o.createdAt) : undefined,
      }));
    }
    return getAllLocalOrders();
  }

  const mapped = ((data ?? []) as Record<string, unknown>[])
    .map(mapOrderRow)
    .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));

  writeCacheEnvelopeData(ADMIN_ORDERS_CACHE_KEY, mapped);
  emitSyncStatus({
    permissionDenied: false,
    lastError: null,
    tablesChecked: true,
    orderCount: mapped.length,
  });
  return mapped;
}

export async function fetchUserOrders(uid: string, email?: string): Promise<Order[]> {
  const all = await fetchAllOrders(true);
  const local = getAllLocalOrders();
  const seen = new Set(all.map((o) => o.id));
  const combined = [...all, ...local.filter((o) => !seen.has(o.id))];
  const targetEmail = email?.trim().toLowerCase() || '';
  return combined.filter(
    (o) =>
      (uid && o.customerId === uid) ||
      (targetEmail && o.customerEmail?.trim().toLowerCase() === targetEmail)
  );
}

export async function updateOrderStatusInStore(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const safeId = orderId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  updateLocalOrderStatus(safeId, status);
  saveOrderMetaEntry(safeId, { adminSeen: true });

  await adaptiveWriteRow('orders', 'update', safeId, [
    { status },
    { status, admin_seen: true },
    { status, adminSeen: true },
  ]).catch((err) => {
    if (!isPermissionDeniedError(err)) throw err;
  });
}

export async function markOrderSeenInStore(orderId: string): Promise<void> {
  const safeId = orderId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  markLocalOrderSeen(safeId);
  saveOrderMetaEntry(safeId, { adminSeen: true });

  await adaptiveWriteRow('orders', 'update', safeId, [
    { admin_seen: true },
    { adminSeen: true },
  ]).catch(() => {
    // Seen status is already saved in localStorage
  });
}

export function subscribeToAdminOrders(
  onOrders: (orders: Order[]) => void,
  onError?: (err: Error) => void,
  _maxDocs = 40
): () => void {
  let cancelled = false;

  const runFetch = async () => {
    try {
      const list = await fetchAllOrders(true);
      if (!cancelled) onOrders(list);
    } catch (err) {
      if (!cancelled) {
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    }
  };

  void runFetch();
  const intervalId = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void runFetch();
    }
  }, 25000);

  return () => {
    cancelled = true;
    window.clearInterval(intervalId);
  };
}

/* ======================== CUSTOMERS, PROFILES & WISHLIST ======================== */

function loadLocalProfilesMap(): Record<string, UserProfile> {
  try {
    const raw = window.localStorage.getItem(LOCAL_PROFILES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, UserProfile>)
      : {};
  } catch {
    return {};
  }
}

export async function fetchAllCustomersFromStore(
  _forceRefresh = false
): Promise<UserProfile[]> {
  const profilesMap = loadLocalProfilesMap();
  const localAccs = getLocalAccounts();
  const result = new Map<string, UserProfile>();

  Object.values(profilesMap).forEach((p) => {
    if (p.email) result.set(p.email.toLowerCase(), p);
  });
  localAccs.forEach((a) => {
    const key = a.email.trim().toLowerCase();
    if (!result.has(key)) {
      result.set(key, {
        uid: `local-${key.replace(/[^a-z0-9]/gi, '_')}`,
        name: a.name,
        phone: a.phone,
        email: key,
      });
    }
  });
  return Array.from(result.values());
}

export async function fetchUserProfile(user: StoreUser): Promise<UserProfile> {
  const profilesMap = loadLocalProfilesMap();
  const existing = profilesMap[user.uid] ?? profilesMap[user.email.toLowerCase()];
  if (existing) return existing;
  return {
    uid: user.uid,
    name: user.displayName || 'Valued Customer',
    phone: user.phone || '',
    email: user.email || '',
  };
}

export async function saveUserProfile(
  profile: UserProfile
): Promise<UserProfile> {
  const cleanName = profile.name.trim().slice(0, 100) || 'Valued Customer';
  const cleanPhone = profile.phone.trim().slice(0, 24);
  const cleanEmail =
    profile.email.trim().toLowerCase().slice(0, 150) ||
    currentStoreUserSnapshot?.email ||
    'customer@gitvarieties.com';

  const saved: UserProfile = {
    uid: profile.uid,
    name: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
  };

  try {
    const profilesMap = loadLocalProfilesMap();
    profilesMap[profile.uid] = saved;
    profilesMap[cleanEmail] = saved;
    window.localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify(profilesMap));
    updateLocalAccountProfile({
      email: cleanEmail,
      name: cleanName,
      phone: cleanPhone,
    });
  } catch {
    // Ignore storage issues
  }

  await supabase.auth
    .updateUser({
      data: { full_name: cleanName, phone: cleanPhone },
    })
    .catch(() => {
      // Non-fatal if offline or local session
    });

  return saved;
}

export async function fetchSavedItems(uid: string): Promise<SavedItem[]> {
  try {
    const perUser = window.localStorage.getItem(`${LOCAL_SAVED_KEY}_${uid}`);
    const fallback = window.localStorage.getItem(LOCAL_SAVED_KEY);
    const raw = perUser ?? fallback;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedItem[]) : [];
  } catch {
    return [];
  }
}

export async function saveProductToWishlist(
  uid: string,
  product: Product
): Promise<SavedItem> {
  const item: SavedItem = {
    productId: product.id,
    name: product.name.trim().slice(0, 100),
    category: normalizeCategory(product.category),
    priceNgn: Math.max(1, Math.round(product.priceNgn)),
    imageUrl: product.imageUrl.trim().slice(0, 750000),
  };
  const current = await fetchSavedItems(uid);
  const next = [item, ...current.filter((s) => s.productId !== item.productId)];
  try {
    window.localStorage.setItem(`${LOCAL_SAVED_KEY}_${uid}`, JSON.stringify(next));
    window.localStorage.setItem(LOCAL_SAVED_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage issues
  }
  return item;
}

export async function removeProductFromWishlist(
  uid: string,
  productId: string
): Promise<void> {
  const current = await fetchSavedItems(uid);
  const next = current.filter((s) => s.productId !== productId);
  try {
    window.localStorage.setItem(`${LOCAL_SAVED_KEY}_${uid}`, JSON.stringify(next));
    window.localStorage.setItem(LOCAL_SAVED_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage issues
  }
}
