import { type User as SupabaseAuthUser } from '@supabase/supabase-js';
import {
  INITIAL_PRODUCTS,
  isFakeStarterProduct,
} from '../data/initialProducts';
import {
  ADMIN_EMAIL,
  buildWhatsAppUrlFromDisplay,
  DEFAULT_CATEGORY_SHOWCASE,
  DEFAULT_STORE_SETTINGS,
  deriveOrderCodeFromId,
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
  type TrackedOrder,
  type UserProfile,
} from '../types';
import {
  deriveReceiptFileName,
  getSafeReceiptUrl,
  uploadOrderReceiptToStorage,
  type PreparedReceiptPayload,
} from './receiptUtils';
import {
  getAllLocalOrders,
  getLocalAccounts,
  getLocalCategoriesOverride,
  getLocalCatalogOverride,
  getLocalSettingsOverride,
  markLocalOrderSeen,
  saveLocalCatalogOverride,
  saveLocalCategoriesOverride,
  saveLocalOrderHistory,
  saveLocalSettingsOverride,
  signOutLocalAccount,
  signUpLocalAccount,
  updateLocalAccountProfile,
  updateLocalOrderStatus,
} from './localAuth';
import { supabase } from './supabase';
import { VIDEO_STORAGE_PREFIX } from './videoUtils';

export interface StoreUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  phone?: string;
  role?: string;
  isAdmin?: boolean;
}

export interface SupabaseSyncStatus {
  permissionDenied: boolean;
  lastError: string | null;
  tablesChecked: boolean;
  productCount: number | null;
  orderCount: number | null;
}

export const SUPABASE_STATUS_EVENT = 'git-varieties-supabase-status';
export const PASSWORD_RECOVERY_EVENT = 'git-varieties-password-recovery';

export const SUPABASE_SQL_SETUP_SNIPPET = `-- Run this in your Supabase Dashboard -> SQL Editor to configure products, profiles & authenticated orders
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id);
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_email text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS city text;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.products TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.orders TO authenticated;

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read products" ON public.products;
CREATE POLICY "Public read products" ON public.products FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public write products" ON public.products;
CREATE POLICY "Public write products" ON public.products FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Users manage own profile" ON public.profiles;
CREATE POLICY "Users manage own profile" ON public.profiles FOR ALL TO authenticated USING (auth.uid() = id OR auth.jwt()->>'email' = 'gitvarieties@gmail.com') WITH CHECK (auth.uid() = id OR auth.jwt()->>'email' = 'gitvarieties@gmail.com');

DROP POLICY IF EXISTS "Authenticated insert own orders" ON public.orders;
CREATE POLICY "Authenticated insert own orders" ON public.orders FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own orders or admin reads all" ON public.orders;
CREATE POLICY "Users read own orders or admin reads all" ON public.orders FOR SELECT TO authenticated USING (auth.uid() = user_id OR auth.jwt()->>'email' = 'gitvarieties@gmail.com');

DROP POLICY IF EXISTS "Admin update orders" ON public.orders;
CREATE POLICY "Admin update orders" ON public.orders FOR UPDATE TO authenticated USING (auth.jwt()->>'email' = 'gitvarieties@gmail.com') WITH CHECK (auth.jwt()->>'email' = 'gitvarieties@gmail.com');`;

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
    if (key === PRODUCTS_CACHE_KEY && Array.isArray(data)) {
      try {
        const compact = (data as unknown as Product[]).map((p) =>
          p.videoUrl && p.videoUrl.startsWith('data:video/') && p.videoUrl.length > 300000
            ? { ...p, videoUrl: undefined }
            : p
        );
        window.localStorage.setItem(
          key,
          JSON.stringify({ ts: Date.now(), data: compact })
        );
      } catch {
        // Ignore storage quota overflow
      }
    }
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
    if (/413|payload too large|request entity too large/i.test(msg)) {
      return 'Uploaded video file is too large for database sync without Supabase Storage. Please upload a smaller MP4 or paste a YouTube/TikTok/Instagram link.';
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
  const userMeta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
  const email = (user.email ?? '').trim().toLowerCase();
  const displayName = String(
    userMeta.full_name ??
      userMeta.name ??
      (email ? email.split('@')[0] : 'Valued Customer')
  ).trim();
  const phone = typeof userMeta.phone === 'string' ? userMeta.phone : '';
  const rawRole = String(appMeta.role ?? userMeta.role ?? '')
    .trim()
    .toLowerCase();
  const hasAdminRole =
    email === ADMIN_EMAIL ||
    rawRole === 'admin' ||
    rawRole === 'superadmin' ||
    rawRole === 'owner' ||
    appMeta.is_admin === true ||
    userMeta.is_admin === true;

  return {
    uid: user.id,
    email,
    displayName: displayName || (hasAdminRole ? 'Store Admin' : 'Valued Customer'),
    emailVerified: Boolean(user.email_confirmed_at || hasAdminRole),
    phone,
    role: hasAdminRole ? 'admin' : rawRole || 'customer',
    isAdmin: hasAdminRole,
  };
}

export function getCurrentStoreUser(): StoreUser | null {
  return currentStoreUserSnapshot;
}

export function isVerifiedAdmin(user: StoreUser | null): boolean {
  if (!user) return false;
  const email = (user.email ?? '').toLowerCase().trim();
  const role = (user.role ?? '').toLowerCase().trim();
  return Boolean(
    user.isAdmin ||
      email === ADMIN_EMAIL ||
      role === 'admin' ||
      role === 'superadmin' ||
      role === 'owner'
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
      currentStoreUserSnapshot = mapped;
      callback(mapped);
    })
    .catch(() => {
      if (!active) return;
      currentStoreUserSnapshot = null;
      callback(null);
    });

  const { data: subscriptionWrapper } = supabase.auth.onAuthStateChange(
    (event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(PASSWORD_RECOVERY_EVENT));
      }
      const mapped = mapSupabaseUser(session?.user ?? null);
      currentStoreUserSnapshot = mapped;
      callback(mapped);
    }
  );

  return () => {
    active = false;
    subscriptionWrapper.subscription.unsubscribe();
  };
}

async function upsertSupabaseProfileRow(input: {
  id: string;
  fullName: string;
  email: string;
  phone: string;
}): Promise<void> {
  const { error } = await supabase.from('profiles').upsert(
    {
      id: input.id,
      full_name: input.fullName,
      email: input.email,
      phone: input.phone,
    },
    { onConflict: 'id' }
  );

  if (error) {
    const missing = extractMissingColumnFromError(error);
    if (missing === 'full_name') {
      await supabase.from('profiles').upsert(
        {
          id: input.id,
          name: input.fullName,
          email: input.email,
          phone: input.phone,
        },
        { onConflict: 'id' }
      );
    }
  }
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
  if (!/^[0-9+\-\s()]{7,24}$/.test(cleanPhone)) {
    throw new Error('Please enter a valid Phone Number (at least 7 digits).');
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

  const authUserId = data.user?.id;
  if (authUserId) {
    await upsertSupabaseProfileRow({
      id: authUserId,
      fullName: cleanName,
      email: normalizedEmail,
      phone: cleanPhone,
    }).catch(() => {
      // If email confirmation is required, profile row will also sync upon first sign-in
    });
  }

  signUpLocalAccount({
    name: cleanName,
    phone: cleanPhone,
    email: normalizedEmail,
  });

  if (!data.session) {
    throw new Error(
      'Account created! Please check your email inbox to confirm your address, then Sign In.'
    );
  }

  const mapped = mapSupabaseUser(data.user ?? null);
  if (!mapped) {
    throw new Error('Account created, please sign in with your email and password.');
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
        'Please confirm your email via the link sent to your inbox before signing in.'
      );
    }
    throw new Error(
      /invalid login credentials/i.test(error.message)
        ? 'Incorrect email or password. Please check your credentials or tap Forgot Password.'
        : error.message
    );
  }

  const mapped = mapSupabaseUser(data.user);
  if (!mapped) {
    throw new Error('Sign in did not return a user session.');
  }
  currentStoreUserSnapshot = mapped;

  // Ensure a row exists in profiles table on login as well
  await fetchUserProfile(mapped).catch(() => {
    // Non-fatal if profiles RLS is still being configured
  });

  return mapped;
}

export async function sendPasswordReset(
  emailInput: string,
  redirectPath?: string
): Promise<void> {
  const normalizedEmail = emailInput.trim().toLowerCase().slice(0, 150);
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('Please enter your Email Address first.');
  }
  const targetPath =
    redirectPath ??
    (typeof window !== 'undefined' &&
    window.location.pathname.toLowerCase().startsWith('/admin')
      ? '/admin'
      : '/');
  const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
    redirectTo:
      typeof window !== 'undefined'
        ? `${window.location.origin}${targetPath}`
        : undefined,
  });
  if (error) {
    throw new Error(error.message || 'Could not send password reset email.');
  }
}

export async function updateSupabasePassword(newPassword: string): Promise<void> {
  if (!newPassword || newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    throw new Error(error.message || 'Could not update password.');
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
  videoUrl?: string | null;
  inStock: boolean;
  stockQty?: number | null;
  featured: boolean;
}

function normalizeImageUrls(primaryUrl: string, gallery?: string[]): string[] {
  const combined = [
    ...(Array.isArray(gallery) ? gallery : []),
    primaryUrl,
  ]
    .map((u) => String(u ?? '').trim())
    .filter((u) => u.length >= 1 && !u.startsWith(VIDEO_STORAGE_PREFIX))
    .map((u) => u.slice(0, 750000));
  const deduped: string[] = [];
  for (const url of combined) {
    if (!deduped.includes(url)) {
      deduped.push(url);
    }
    if (deduped.length >= 5) break;
  }
  return deduped;
}

function sanitizeVideoUrl(raw?: string | null): string | null {
  const clean = String(raw ?? '').trim();
  if (!clean) return null;
  if (clean.startsWith('data:video/')) {
    return clean.slice(0, 30000000);
  }
  return clean.slice(0, 1000);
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
  videoUrl: string | null;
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
  const videoUrl = sanitizeVideoUrl(input.videoUrl);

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
    videoUrl,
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
  videoUrl?: string;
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
    const safeVideoMeta =
      meta.videoUrl &&
      meta.videoUrl.startsWith('data:video/') &&
      meta.videoUrl.length > 300000
        ? undefined
        : meta.videoUrl;
    const merged: StoredProductMeta = {
      ...existing,
      ...meta,
      videoUrl: safeVideoMeta,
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
    videoUrl: stored?.videoUrl ?? starterMatch?.videoUrl,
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

  const rawPrimaryUrl = String(
    data.imageUrl ?? data.image_url ?? data.image ?? ''
  ).trim();
  const primaryUrl = rawPrimaryUrl.startsWith(VIDEO_STORAGE_PREFIX)
    ? ''
    : rawPrimaryUrl;
  const rawGalleryAll = parseImageUrlsField(
    data.imageUrls ?? data.image_urls ?? data.images
  );
  const videoEntryInGallery = rawGalleryAll.find((u) =>
    u.startsWith(VIDEO_STORAGE_PREFIX)
  );
  const extractedVideoFromGallery = videoEntryInGallery
    ? videoEntryInGallery.slice(VIDEO_STORAGE_PREFIX.length).trim()
    : '';
  const rawGalleryImagesOnly = rawGalleryAll.filter(
    (u) => !u.startsWith(VIDEO_STORAGE_PREFIX)
  );
  const parsedGallery = normalizeImageUrls(primaryUrl, rawGalleryImagesOnly);
  const resolvedVideoUrl = String(
    data.videoUrl ??
      data.video_url ??
      extractedVideoFromGallery ??
      metaFallback.videoUrl ??
      ''
  ).trim();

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
    videoUrl: resolvedVideoUrl || undefined,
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
  const supabaseImagesWithVideo = sanitized.videoUrl
    ? [...sanitized.imageUrls, `${VIDEO_STORAGE_PREFIX}${sanitized.videoUrl}`]
    : sanitized.imageUrls;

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
    images: supabaseImagesWithVideo,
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
    video_url: sanitized.videoUrl,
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
    videoUrl: sanitized.videoUrl,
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

    for (let attempt = 0; attempt < 35; attempt++) {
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

/* ======================== CACHE-FIRST PRODUCTS & REAL PRODUCT RECOVERY ======================== */

const PURGE_FAKE_FLAG_KEY = 'git_varieties_purged_fake_samples_v1';

function looksLikeRawProductRecord(raw: unknown): raw is Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const rec = raw as Record<string, unknown>;
  const name = String(rec.name ?? rec.title ?? '').trim();
  if (name.length < 2) return false;
  const price = Number(rec.priceNgn ?? rec.price_ngn ?? rec.price ?? 0);
  if (!Number.isFinite(price) || price <= 0) return false;
  const img = String(rec.imageUrl ?? rec.image_url ?? rec.image ?? '').trim();
  const imgs = Array.isArray(rec.imageUrls ?? rec.image_urls ?? rec.images)
    ? ((rec.imageUrls ?? rec.image_urls ?? rec.images) as unknown[])
    : [];
  return img.length > 0 || imgs.length > 0 || typeof rec.category === 'string';
}

function extractRealProductsFromUnknown(raw: unknown): Product[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    if (Array.isArray(rec.data)) list = rec.data;
    else if (Array.isArray(rec.products)) list = rec.products;
    else if (Array.isArray(rec.items)) list = rec.items;
    else if (looksLikeRawProductRecord(rec)) list = [rec];
  }

  const real: Product[] = [];
  for (const entry of list) {
    if (!looksLikeRawProductRecord(entry)) continue;
    const mapped = mapProductRow(entry);
    if (!mapped.name || !mapped.imageUrl) continue;
    if (isFakeStarterProduct(mapped)) continue;
    real.push(mapped);
  }
  return real;
}

export function purgeFakeStarterProductsFromLocalStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const ls = window.localStorage;
    const localOverride = getLocalCatalogOverride();
    if (localOverride && localOverride.some((p) => isFakeStarterProduct(p))) {
      saveLocalCatalogOverride(
        localOverride.filter((p) => !isFakeStarterProduct(p))
      );
    }

    const legacyCached = readCacheEnvelopeData<Product[]>(PRODUCTS_CACHE_KEY);
    if (legacyCached && legacyCached.some((p) => isFakeStarterProduct(p))) {
      writeCacheEnvelopeData(
        PRODUCTS_CACHE_KEY,
        legacyCached.filter((p) => !isFakeStarterProduct(p))
      );
    }

    const savedRaw = ls.getItem(LOCAL_SAVED_KEY);
    if (savedRaw) {
      const parsed = JSON.parse(savedRaw);
      if (Array.isArray(parsed)) {
        const cleanedSaved = parsed.filter(
          (item: { productId?: string; name?: string }) =>
            !isFakeStarterProduct({
              id: item.productId,
              name: item.name,
            })
        );
        if (cleanedSaved.length !== parsed.length) {
          ls.setItem(LOCAL_SAVED_KEY, JSON.stringify(cleanedSaved));
        }
      }
    }

    ls.setItem(PURGE_FAKE_FLAG_KEY, '1');
  } catch {
    // Ignore storage quota / parse errors
  }
}

export function recoverRealCachedProductsFromLocalStorage(): Product[] {
  purgeFakeStarterProductsFromLocalStorage();
  if (typeof window === 'undefined') return [];

  const candidates: Product[] = [];
  const skipKeyPattern =
    /orders|cart|categories|settings|profiles|accounts|session|reviews|banners|pages|blog|seen_order|supabase|sb-/i;

  // Priority keys from current & earlier Firestore cache versions
  const priorityKeys = [
    'git_varieties_local_products',
    PRODUCTS_CACHE_KEY,
    'git_varieties_fs_cache_v1_products',
    'git_varieties_products_backup',
  ];

  const scannedKeys = new Set<string>();
  const tryScanKey = (key: string) => {
    if (scannedKeys.has(key) || skipKeyPattern.test(key)) return;
    scannedKeys.add(key);
    try {
      const rawText = window.localStorage.getItem(key);
      if (!rawText || rawText.length < 4 || rawText[0] === '1') return;
      if (rawText[0] !== '[' && rawText[0] !== '{') return;
      const parsed = JSON.parse(rawText);
      const found = extractRealProductsFromUnknown(parsed);
      if (found.length > 0) {
        candidates.push(...found);
      }
    } catch {
      // Skip non-JSON or unrelated keys
    }
  };

  for (const key of priorityKeys) {
    tryScanKey(key);
  }
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key) tryScanKey(key);
    }
  } catch {
    // Ignore enumeration issues
  }

  const deduped = new Map<string, Product>();
  for (const prod of candidates) {
    if (isFakeStarterProduct(prod)) continue;
    const key = prod.name.trim().toLowerCase();
    if (!deduped.has(key)) {
      deduped.set(key, prod);
    }
  }
  return Array.from(deduped.values());
}

async function scanIndexedDbForRealProducts(): Promise<Product[]> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return [];
  const found: Product[] = [];
  const idb = window.indexedDB as IDBFactory & {
    databases?: () => Promise<Array<{ name?: string }>>;
  };
  if (typeof idb.databases !== 'function') return [];

  try {
    const dbs = await Promise.race([
      idb.databases(),
      new Promise<Array<{ name?: string }>>((resolve) =>
        window.setTimeout(() => resolve([]), 1200)
      ),
    ]);
    for (const dbInfo of dbs) {
      const dbName = dbInfo.name;
      if (!dbName || /supabase/i.test(dbName)) continue;
      await new Promise<void>((resolve) => {
        let finished = false;
        const done = () => {
          if (!finished) {
            finished = true;
            resolve();
          }
        };
        const timer = window.setTimeout(done, 1000);
        try {
          const req = window.indexedDB.open(dbName);
          req.onerror = () => {
            window.clearTimeout(timer);
            done();
          };
          req.onsuccess = () => {
            try {
              const db = req.result;
              const storeNames = Array.from(db.objectStoreNames).filter(
                (name) => !/supabase/i.test(name)
              );
              if (storeNames.length === 0) {
                db.close();
                window.clearTimeout(timer);
                done();
                return;
              }
              const tx = db.transaction(storeNames, 'readonly');
              tx.oncomplete = () => {
                db.close();
                window.clearTimeout(timer);
                done();
              };
              tx.onerror = () => {
                db.close();
                window.clearTimeout(timer);
                done();
              };
              for (const sName of storeNames) {
                try {
                  const getAllReq = tx.objectStore(sName).getAll();
                  getAllReq.onsuccess = () => {
                    const vals = Array.isArray(getAllReq.result)
                      ? getAllReq.result
                      : [];
                    for (const val of vals) {
                      const extracted = extractRealProductsFromUnknown(val);
                      if (extracted.length > 0) {
                        found.push(...extracted);
                      }
                    }
                  };
                } catch {
                  // Ignore inaccessible object store
                }
              }
            } catch {
              window.clearTimeout(timer);
              done();
            }
          };
        } catch {
          window.clearTimeout(timer);
          done();
        }
      });
    }
  } catch {
    return [];
  }

  const deduped = new Map<string, Product>();
  for (const prod of found) {
    if (isFakeStarterProduct(prod)) continue;
    const key = prod.name.trim().toLowerCase();
    if (!deduped.has(key)) {
      deduped.set(key, prod);
    }
  }
  return Array.from(deduped.values());
}

export function getSourceProductsForMigration(): Product[] {
  return recoverRealCachedProductsFromLocalStorage();
}

export function getCachedCatalogProductsImmediate(): Product[] {
  return recoverRealCachedProductsFromLocalStorage();
}

function persistProductsToLocalCache(products: Product[]): void {
  const realOnly = products.filter((p) => !isFakeStarterProduct(p));
  writeCacheEnvelopeData(PRODUCTS_CACHE_KEY, realOnly);
  saveLocalCatalogOverride(realOnly);
}

export async function migrateCachedProductsToSupabase(
  explicitSource?: Product[]
): Promise<{ migratedCount: number; products: Product[] }> {
  const cachedSource = recoverRealCachedProductsFromLocalStorage();
  const idbSource = await scanIndexedDbForRealProducts();
  const sourceMap = new Map<string, Product>();

  for (const item of [...idbSource, ...cachedSource]) {
    if (!isFakeStarterProduct(item)) {
      sourceMap.set(item.name.trim().toLowerCase(), item);
    }
  }
  if (explicitSource && explicitSource.length > 0) {
    for (const item of explicitSource) {
      if (!isFakeStarterProduct(item)) {
        sourceMap.set(item.name.trim().toLowerCase(), item);
      }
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

  // Purge any leftover fake sample rows in Supabase products table immediately
  const fakeIdsInDb = existingMapped
    .filter((p) => isFakeStarterProduct(p))
    .map((p) => p.id);
  if (fakeIdsInDb.length > 0) {
    await supabase.from('products').delete().in('id', fakeIdsInDb);
  }

  const realExisting = existingMapped.filter((p) => !isFakeStarterProduct(p));
  const existingById = new Map(realExisting.map((p) => [p.id, p]));
  const existingByName = new Map(
    realExisting.map((p) => [p.name.trim().toLowerCase(), p])
  );

  if (source.length === 0) {
    // Keep any real products already in Supabase; if 0 exist, leave table EMPTY
    persistProductsToLocalCache(realExisting);
    emitSyncStatus({
      permissionDenied: false,
      lastError: null,
      tablesChecked: true,
      productCount: realExisting.length,
    });
    return { migratedCount: 0, products: realExisting };
  }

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
      videoUrl: item.videoUrl ?? null,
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
      videoUrl: sanitized.videoUrl ?? undefined,
      featured: sanitized.featured,
      reviews: item.reviews,
      isStarterPlaceholder: false,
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
  _forceRefresh = false
): Promise<Product[]> {
  purgeFakeStarterProductsFromLocalStorage();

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
  const mappedAll = rows.map(mapProductRow);

  // Immediately delete any leftover fake/sample rows found in Supabase
  const fakeIds = mappedAll
    .filter((p) => isFakeStarterProduct(p))
    .map((p) => p.id);
  if (fakeIds.length > 0) {
    void supabase.from('products').delete().in('id', fakeIds);
  }

  const realRows = mappedAll.filter((p) => !isFakeStarterProduct(p));

  if (realRows.length === 0) {
    const localReal = recoverRealCachedProductsFromLocalStorage();
    const idbReal = await scanIndexedDbForRealProducts();
    const combinedMap = new Map<string, Product>();
    for (const p of [...idbReal, ...localReal]) {
      if (!isFakeStarterProduct(p)) {
        combinedMap.set(p.name.trim().toLowerCase(), p);
      }
    }
    const recoveredReal = Array.from(combinedMap.values());

    if (recoveredReal.length > 0) {
      try {
        const res = await migrateCachedProductsToSupabase(recoveredReal);
        return res.products;
      } catch (migErr) {
        emitSyncStatus({
          permissionDenied: isPermissionDeniedError(migErr),
          lastError: formatSupabaseError(
            migErr,
            'Could not restore cached products to Supabase.'
          ),
          tablesChecked: true,
        });
        return recoveredReal;
      }
    }

    // Leave products table EMPTY (0 products) - NEVER insert sample products
    persistProductsToLocalCache([]);
    emitSyncStatus({
      permissionDenied: false,
      lastError: null,
      tablesChecked: true,
      productCount: 0,
    });
    return [];
  }

  persistProductsToLocalCache(realRows);
  emitSyncStatus({
    permissionDenied: false,
    lastError: null,
    tablesChecked: true,
    productCount: realRows.length,
  });
  return realRows;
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
    videoUrl: sanitized.videoUrl ?? undefined,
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
        videoUrl: sanitized.videoUrl ?? undefined,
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
    videoUrl: sanitized.videoUrl ?? undefined,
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
        videoUrl: sanitized.videoUrl ?? undefined,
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
  customerEmail?: string;
  customerPhone: string;
  state: string;
  city?: string;
  deliveryAddress: string;
  deliveryLocation: DeliveryLocation;
  deliveryNote: string;
  items: OrderItem[];
  subtotalNgn: number;
  deliveryFeeNgn: number;
  receiptFile?: PreparedReceiptPayload | null;
  receiptDataUrl?: string;
  receiptFileName: string;
  hasConfirmedTransfer: boolean;
  onProgress?: (stage: 'uploading_receipt' | 'creating_order') => void;
}

interface StoredOrderMeta {
  orderNumber?: string;
  customerId?: string;
  customerEmail?: string;
  state?: string;
  city?: string;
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

function parseOrderItemsJson(rawItems: unknown): OrderItem[] {
  let rawItemsList: unknown[] = [];
  if (Array.isArray(rawItems)) {
    rawItemsList = rawItems;
  } else if (typeof rawItems === 'string') {
    try {
      const p = JSON.parse(rawItems);
      if (Array.isArray(p)) rawItemsList = p;
    } catch {
      rawItemsList = [];
    }
  }

  return rawItemsList
    .filter(
      (it): it is Record<string, unknown> => Boolean(it) && typeof it === 'object'
    )
    .map((it) => {
      const unitPrice = Math.max(
        0,
        Math.round(Number(it.price ?? it.priceNgn ?? it.price_ngn ?? 0))
      );
      const rawVariant = it.variant ?? it.option;
      return {
        name: String(it.name ?? 'Item').trim(),
        price: unitPrice,
        priceNgn: unitPrice,
        quantity: Math.max(1, Math.round(Number(it.quantity ?? 1))),
        size:
          it.size != null && String(it.size).trim()
            ? String(it.size).trim()
            : null,
        color:
          it.color != null && String(it.color).trim()
            ? String(it.color).trim()
            : null,
        variant:
          rawVariant != null && String(rawVariant).trim()
            ? String(rawVariant).trim()
            : null,
      };
    });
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

  const parsedItems = parseOrderItemsJson(data.items);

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
    (sum, it) =>
      sum +
      Number(it.price ?? it.priceNgn ?? 0) * Math.max(1, Number(it.quantity || 1)),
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

  const fallbackOrderNum = /^(HOO|GV)-/i.test(orderId)
    ? orderId
    : `GV-${orderId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'ORDER'}`;

  const rawStatus = String(data.status ?? '').trim();

  return {
    id: orderId,
    orderNumber: String(
      data.orderNumber ??
        data.order_number ??
        data.order_ref ??
        data.reference ??
        data.order_id ??
        orderMeta?.orderNumber ??
        fallbackOrderNum
    ),
    customerId: String(
      data.user_id ??
        data.userId ??
        data.customerId ??
        data.customer_id ??
        orderMeta?.customerId ??
        ''
    ),
    customerName: String(
      data.customerName ?? data.customer_name ?? data.name ?? ''
    ),
    customerPhone: String(
      data.phone ??
        data.customerPhone ??
        data.customer_phone ??
        ''
    ),
    customerEmail: data.customerEmail
      ? String(data.customerEmail)
      : data.customer_email
      ? String(data.customer_email)
      : orderMeta?.customerEmail,
    state: String(data.state ?? orderMeta?.state ?? 'Lagos'),
    city: String(data.city ?? orderMeta?.city ?? ''),
    deliveryAddress: String(
      data.address ??
        data.deliveryAddress ??
        data.delivery_address ??
        data.customer_address ??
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
    ...(() => {
      const safeReceiptUrl = getSafeReceiptUrl(
        String(
          data.receipt_url ??
            data.payment_proof ??
            data.payment_proof_url ??
            data.payment_receipt ??
            data.receipt_data_url ??
            data.receiptDataUrl ??
            orderMeta?.receiptDataUrl ??
            ''
        )
      );
      const storedReceiptFileName = String(
        data.receipt_file_name ??
          data.receiptFileName ??
          orderMeta?.receiptFileName ??
          ''
      ).trim();
      return {
        receiptUrl: safeReceiptUrl || undefined,
        receiptDataUrl: safeReceiptUrl,
        receiptFileName: safeReceiptUrl
          ? deriveReceiptFileName(safeReceiptUrl, storedReceiptFileName)
          : '',
      };
    })(),
    hasConfirmedTransfer: Boolean(
      data.hasConfirmedTransfer ??
        data.has_confirmed_transfer ??
        orderMeta?.hasConfirmedTransfer ??
        true
    ),
    status: (rawStatus ? (rawStatus as OrderStatus) : 'Awaiting Verification'),
    adminSeen: typeof rawAdminSeen === 'boolean' ? rawAdminSeen : undefined,
    createdAt,
  };
}

export async function submitCustomerOrder(
  input: CreateOrderInput
): Promise<Order> {
  // Enforce authenticated Supabase user — never allow guest checkout
  const { data: sessionRes } = await supabase.auth.getSession();
  const authUser = sessionRes?.session?.user ?? null;
  if (!authUser) {
    throw new Error('Please login or create account to place your order');
  }

  const authUid = authUser.id;
  const authEmail = (authUser.email ?? currentStoreUserSnapshot?.email ?? '')
    .trim()
    .toLowerCase();
  if (!authEmail) {
    throw new Error('Please login or create account to place your order');
  }

  const authMeta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const profileNameFallback = String(
    authMeta.full_name ?? authMeta.name ?? currentStoreUserSnapshot?.displayName ?? ''
  ).trim();
  const customerName = (input.customerName.trim() || profileNameFallback).slice(
    0,
    100
  );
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
  const city = (input.city ?? state).trim().slice(0, 80);
  if (city.length < 2) {
    throw new Error('Please enter your delivery city.');
  }
  const deliveryAddress = input.deliveryAddress.trim().slice(0, 250);
  if (deliveryAddress.length < 5) {
    throw new Error('Please enter your delivery address.');
  }
  const deliveryNote = input.deliveryNote.trim().slice(0, 300);

  const preuploadedReceiptUrl = getSafeReceiptUrl(input.receiptDataUrl);
  const hasReceiptFile = Boolean(input.receiptFile?.blob && input.receiptFile.blob.size > 0);
  const hasPreuploadedHttpsReceipt = preuploadedReceiptUrl.startsWith('https://');
  const receiptFileName = input.receiptFileName.trim().slice(0, 200);
  if ((!hasReceiptFile && !hasPreuploadedHttpsReceipt) || !receiptFileName) {
    throw new Error('Please upload your payment receipt (image or PDF).');
  }
  if (!input.hasConfirmedTransfer) {
    throw new Error('Please tick "I have sent the money" to place your order.');
  }

  // Strictly map items to ONLY { name, price, quantity, size, color } — never image/base64/description
  const supabaseItems: Array<{
    name: string;
    price: number;
    quantity: number;
    size: string | null;
    color: string | null;
  }> = input.items.slice(0, 30).map((item) => ({
    name: String(item.name ?? '').trim().slice(0, 100),
    price: Math.max(1, Math.round(Number(item.price ?? item.priceNgn ?? 0))),
    quantity: Math.min(99, Math.max(1, Math.round(Number(item.quantity ?? 1)))),
    size:
      item.size && String(item.size).trim()
        ? String(item.size).trim().slice(0, 60)
        : null,
    color:
      item.color && String(item.color).trim()
        ? String(item.color).trim().slice(0, 60)
        : null,
  }));

  if (supabaseItems.length === 0) {
    throw new Error('Your cart is empty.');
  }

  const subtotalNgn = supabaseItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const deliveryFeeNgn = Math.max(0, Math.round(input.deliveryFeeNgn));
  const totalNgn = subtotalNgn + deliveryFeeNgn;

  const customerId = authUid;
  const customerEmail = authEmail;
  const rawOrderId = generateSafeId('ord');
  const orderId = deterministicUuidFromKey(rawOrderId);
  const shortCode = Math.floor(1000 + Math.random() * 9000);
  const orderNumber = `GV-${shortCode}`;
  const nowIso = new Date().toISOString();
  const cleanLocation = input.deliveryLocation.trim().slice(0, 120);
  const fullAddress = `${deliveryAddress} — ${city}, ${state} (${cleanLocation})`;
  const initialStatus: OrderStatus = 'Awaiting Verification';

  // Upload payment receipt to Supabase Storage ("receipts") BEFORE creating the order.
  // If upload fails, throws "Receipt upload failed, try again" and blocks order submission.
  let uploadedReceiptUrl = preuploadedReceiptUrl;
  if (hasReceiptFile && input.receiptFile) {
    input.onProgress?.('uploading_receipt');
    uploadedReceiptUrl = await uploadOrderReceiptToStorage({
      receipt: input.receiptFile,
      orderId,
      userId: customerId,
    });
  }

  input.onProgress?.('creating_order');

  saveOrderMetaEntry(orderId, {
    orderNumber,
    customerId,
    customerEmail,
    state,
    city,
    deliveryAddress,
    deliveryLocation: cleanLocation,
    deliveryNote,
    subtotalNgn,
    deliveryFeeNgn,
    receiptDataUrl: uploadedReceiptUrl,
    receiptFileName,
    hasConfirmedTransfer: true,
    adminSeen: false,
  });

  // Primary Supabase payload with user_id, customer_email, customer_name, phone, address, city, items, total, receipt_url, status.
  // adaptiveWriteRow automatically strips any alias columns not present in the target orders table.
  const primarySupabaseOrderPayload: Record<string, unknown> = {
    id: orderId,
    user_id: customerId,
    customer_email: customerEmail,
    customer_name: customerName,
    phone: customerPhone,
    customer_phone: customerPhone,
    address: deliveryAddress,
    customer_address: fullAddress,
    city,
    state,
    delivery_location: cleanLocation,
    delivery_note: deliveryNote,
    order_number: orderNumber,
    items: supabaseItems,
    subtotal_ngn: subtotalNgn,
    delivery_fee_ngn: deliveryFeeNgn,
    total: totalNgn,
    payment_method: 'Bank Transfer',
    receipt_url: uploadedReceiptUrl,
    payment_proof: uploadedReceiptUrl,
    receipt_file_name: receiptFileName,
    status: initialStatus,
    created_at: nowIso,
  };

  const exactSupabaseOrderPayload: Record<string, unknown> = {
    id: orderId,
    user_id: customerId,
    customer_email: customerEmail,
    customer_name: customerName,
    customer_phone: customerPhone,
    customer_address: fullAddress,
    items: supabaseItems,
    total: totalNgn,
    payment_method: 'Bank Transfer',
    receipt_url: uploadedReceiptUrl,
    payment_proof: uploadedReceiptUrl,
    status: initialStatus,
    created_at: nowIso,
  };

  const snakePayload: Record<string, unknown> = {
    id: orderId,
    order_number: orderNumber,
    user_id: customerId,
    customer_id: customerId,
    customer_email: customerEmail,
    customer_name: customerName,
    phone: customerPhone,
    customer_phone: customerPhone,
    city,
    state,
    address: deliveryAddress,
    delivery_address: deliveryAddress,
    delivery_location: cleanLocation,
    delivery_note: deliveryNote,
    items: supabaseItems,
    subtotal_ngn: subtotalNgn,
    delivery_fee_ngn: deliveryFeeNgn,
    total_ngn: totalNgn,
    receipt_url: uploadedReceiptUrl,
    payment_proof: uploadedReceiptUrl,
    receipt_data_url: uploadedReceiptUrl,
    receipt_file_name: receiptFileName,
    has_confirmed_transfer: true,
    status: initialStatus,
    admin_seen: false,
    created_at: nowIso,
  };

  const camelPayload: Record<string, unknown> = {
    id: orderId,
    orderNumber,
    userId: customerId,
    customerId,
    customerEmail,
    customerName,
    customerPhone,
    city,
    state,
    deliveryAddress,
    deliveryLocation: cleanLocation,
    deliveryNote,
    items: supabaseItems,
    subtotalNgn,
    deliveryFeeNgn,
    totalNgn,
    receiptUrl: uploadedReceiptUrl,
    receiptDataUrl: uploadedReceiptUrl,
    receiptFileName,
    hasConfirmedTransfer: true,
    status: initialStatus,
    adminSeen: false,
    createdAt: nowIso,
  };

  const payloads =
    detectedOrderColumnStyle === 'camel'
      ? [
          primarySupabaseOrderPayload,
          exactSupabaseOrderPayload,
          camelPayload,
          snakePayload,
        ]
      : [
          primarySupabaseOrderPayload,
          exactSupabaseOrderPayload,
          snakePayload,
          camelPayload,
        ];

  const fallbackOrder: Order = {
    id: orderId,
    orderNumber,
    customerId,
    customerEmail,
    customerName,
    customerPhone,
    state,
    city,
    deliveryAddress,
    deliveryLocation: input.deliveryLocation,
    deliveryNote,
    items: supabaseItems.map((it) => ({ ...it, priceNgn: it.price })),
    subtotalNgn,
    deliveryFeeNgn,
    totalNgn,
    receiptUrl: uploadedReceiptUrl,
    receiptDataUrl: uploadedReceiptUrl,
    receiptFileName,
    hasConfirmedTransfer: true,
    status: initialStatus,
    adminSeen: false,
    createdAt: new Date(nowIso),
  };

  try {
    const saved = await adaptiveWriteRow('orders', 'insert', orderId, payloads);
    if (
      saved &&
      !saved.receipt_url &&
      !saved.payment_proof &&
      !saved.payment_proof_url &&
      !saved.payment_receipt &&
      !saved.receipt_data_url &&
      !saved.receiptDataUrl &&
      !saved.receiptUrl
    ) {
      console.warn(
        'Order created without a receipt column on public.orders. Run the 20261218_receipts_storage_and_column.sql migration to persist receipt_url.'
      );
    }
    const mapped = saved ? mapOrderRow(saved) : fallbackOrder;
    saveLocalOrderHistory(mapped, customerEmail);
    return mapped;
  } catch (error) {
    // Still preserve order locally keyed to this user if RLS blocks client insert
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

export async function fetchUserOrders(uid: string): Promise<Order[]> {
  const cleanUid = uid.trim();
  if (!cleanUid) return [];

  let remoteOrders: Order[] = [];
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('user_id', cleanUid)
    .order('created_at', { ascending: false });

  if (!error) {
    remoteOrders = ((data ?? []) as Record<string, unknown>[])
      .map(mapOrderRow)
      .filter((o) => o.customerId === cleanUid);
  } else if (extractMissingColumnFromError(error) === 'user_id') {
    const byCustomer = await supabase
      .from('orders')
      .select('*')
      .eq('customer_id', cleanUid)
      .order('created_at', { ascending: false });
    if (!byCustomer.error) {
      remoteOrders = ((byCustomer.data ?? []) as Record<string, unknown>[])
        .map(mapOrderRow)
        .filter((o) => o.customerId === cleanUid);
    } else {
      const all = await fetchAllOrders(true);
      remoteOrders = all.filter((o) => o.customerId === cleanUid);
    }
  } else if (!isPermissionDeniedError(error)) {
    const all = await fetchAllOrders(true);
    remoteOrders = all.filter((o) => o.customerId === cleanUid);
  }

  const localOwned = getAllLocalOrders().filter(
    (o) => o.customerId === cleanUid
  );
  const seen = new Set(remoteOrders.map((o) => o.id));
  return [...remoteOrders, ...localOwned.filter((o) => !seen.has(o.id))].sort(
    (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
  );
}

export type TrackOrderLookupResult =
  | { status: 'found'; order: TrackedOrder }
  | { status: 'not_found' }
  | { status: 'error'; message: string };

function mapTrackedOrderRow(row: Record<string, unknown>): TrackedOrder {
  const rawId = String(row.id ?? '').trim();
  const explicitNumber = String(
    row.order_number ?? row.orderNumber ?? row.order_ref ?? ''
  ).trim();
  const createdRaw = row.created_at ?? row.createdAt;
  const createdAt =
    createdRaw && !Number.isNaN(Date.parse(String(createdRaw)))
      ? new Date(String(createdRaw))
      : undefined;
  const items = parseOrderItemsJson(row.items);
  const rawTotal = Number(row.total ?? row.total_ngn ?? row.totalNgn ?? 0);
  const itemsSum = items.reduce(
    (sum, it) => sum + (it.price ?? it.priceNgn ?? 0) * it.quantity,
    0
  );

  return {
    orderNumber: explicitNumber || deriveOrderCodeFromId(rawId),
    createdAt,
    customerName:
      String(row.customer_name ?? row.customerName ?? '').trim() || 'Customer',
    status: String(row.status ?? '').trim() || 'Awaiting Verification',
    totalNgn: Number.isFinite(rawTotal) && rawTotal > 0 ? rawTotal : itemsSum,
    items,
  };
}

export async function trackOrderByNumber(
  rawCode: string
): Promise<TrackOrderLookupResult> {
  const cleanCode = rawCode.trim().replace(/^#+/, '').trim().toUpperCase();
  if (
    cleanCode.length < 5 ||
    cleanCode.length > 64 ||
    !/^[A-Z0-9-]+$/.test(cleanCode)
  ) {
    return { status: 'not_found' };
  }

  // Primary path: read-only SECURITY DEFINER RPC (keeps orders table & customer PII protected)
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    'track_order_by_number',
    { p_code: cleanCode }
  );

  if (!rpcError) {
    const firstRow = Array.isArray(rpcData) ? rpcData[0] : rpcData;
    if (firstRow && typeof firstRow === 'object') {
      return {
        status: 'found',
        order: mapTrackedOrderRow(firstRow as Record<string, unknown>),
      };
    }
    return { status: 'not_found' };
  }

  const rpcCode = String((rpcError as { code?: string }).code ?? '');
  const rpcMsg = String(rpcError.message ?? '').toLowerCase();
  const isMissingRpc =
    rpcCode === 'PGRST202' ||
    rpcCode === '42883' ||
    rpcMsg.includes('could not find the function') ||
    rpcMsg.includes('track_order_by_number');

  if (!isMissingRpc) {
    return {
      status: 'error',
      message:
        'Unable to reach the order service right now. Please try again in a moment.',
    };
  }

  // Fallback before the tracking RPC migration is applied (works for signed-in owners/admin
  // and any orders table that already has an order_number column).
  const byNumber = await supabase
    .from('orders')
    .select('id, order_number, customer_name, status, total, items, created_at')
    .ilike('order_number', cleanCode)
    .limit(1);

  if (!byNumber.error) {
    const match = (byNumber.data ?? [])[0] as
      | Record<string, unknown>
      | undefined;
    return match
      ? { status: 'found', order: mapTrackedOrderRow(match) }
      : { status: 'not_found' };
  }

  const missingOrderNumCol =
    extractMissingColumnFromError(byNumber.error) === 'order_number' ||
    String((byNumber.error as { code?: string }).code ?? '') === '42703';

  if (missingOrderNumCol) {
    const fallback = await supabase
      .from('orders')
      .select('id, customer_name, status, total, items, created_at')
      .order('created_at', { ascending: false })
      .limit(200);

    if (!fallback.error) {
      const rows = (fallback.data ?? []) as Record<string, unknown>[];
      const matched = rows.find(
        (r) => deriveOrderCodeFromId(String(r.id ?? '')) === cleanCode
      );
      return matched
        ? { status: 'found', order: mapTrackedOrderRow(matched) }
        : { status: 'not_found' };
    }

    if (isPermissionDeniedError(fallback.error)) {
      return {
        status: 'error',
        message:
          'Unable to look up orders right now. Please sign in to check My Orders or message us on WhatsApp.',
      };
    }

    return {
      status: 'error',
      message:
        'Unable to reach the order service right now. Please try again in a moment.',
    };
  }

  if (isPermissionDeniedError(byNumber.error)) {
    return {
      status: 'error',
      message:
        'Unable to look up orders right now. Please sign in to check My Orders or message us on WhatsApp.',
    };
  }

  return {
    status: 'error',
    message:
      'Unable to reach the order service right now. Please try again in a moment.',
  };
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

  const { data } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone, created_at')
    .limit(500);
  if (Array.isArray(data)) {
    for (const raw of data as Record<string, unknown>[]) {
      const email = String(raw.email ?? '').trim().toLowerCase();
      if (!email) continue;
      result.set(email, {
        uid: String(raw.id ?? ''),
        name: String(raw.full_name ?? raw.name ?? 'Valued Customer').trim(),
        phone: String(raw.phone ?? '').trim(),
        email,
        createdAt: raw.created_at ? new Date(String(raw.created_at)) : undefined,
      });
    }
  }

  Object.values(profilesMap).forEach((p) => {
    const key = p.email?.trim().toLowerCase();
    if (key && !result.has(key)) result.set(key, p);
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
  const cached = profilesMap[user.uid] ?? profilesMap[user.email.toLowerCase()];

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.uid)
    .maybeSingle();

  if (!error && data && typeof data === 'object') {
    const row = data as Record<string, unknown>;
    const resolved: UserProfile = {
      uid: user.uid,
      name:
        String(row.full_name ?? row.name ?? '').trim() ||
        cached?.name ||
        user.displayName ||
        'Valued Customer',
      phone:
        String(row.phone ?? '').trim() || cached?.phone || user.phone || '',
      email:
        String(row.email ?? '').trim().toLowerCase() ||
        user.email.toLowerCase(),
      createdAt: row.created_at ? new Date(String(row.created_at)) : undefined,
    };

    try {
      profilesMap[user.uid] = resolved;
      profilesMap[resolved.email] = resolved;
      window.localStorage.setItem(LOCAL_PROFILES_KEY, JSON.stringify(profilesMap));
    } catch {
      // Ignore storage quota issues
    }
    return resolved;
  }

  const fallback: UserProfile = {
    uid: user.uid,
    name: cached?.name || user.displayName || 'Valued Customer',
    phone: cached?.phone || user.phone || '',
    email: user.email || cached?.email || '',
  };

  if (!error && !data) {
    await upsertSupabaseProfileRow({
      id: user.uid,
      fullName: fallback.name,
      email: fallback.email,
      phone: fallback.phone,
    }).catch(() => {
      // Ignore if profiles table/RLS isn't configured yet
    });
  }

  return fallback;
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

  await upsertSupabaseProfileRow({
    id: profile.uid,
    fullName: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
  }).catch(() => {
    // Non-fatal if profiles table/RLS isn't ready yet
  });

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
      // Non-fatal if offline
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
