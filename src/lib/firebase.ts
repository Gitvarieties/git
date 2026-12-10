import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { INITIAL_PRODUCTS } from '../data/initialProducts';
import {
  clearQuotaCooldown,
  FIRESTORE_PRICING_URL,
  FIRESTORE_QUOTA_EVENT,
  FIRESTORE_QUOTA_UPGRADE_URL,
  invalidateCachedEntry,
  isFirestoreQuotaError,
  isQuotaCooldownActive,
  markQuotaCooldown,
  readCachedEntry,
  writeCachedEntry,
} from './firestoreCache';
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

export {
  clearQuotaCooldown,
  FIRESTORE_PRICING_URL,
  FIRESTORE_QUOTA_EVENT,
  FIRESTORE_QUOTA_UPGRADE_URL,
  isFirestoreQuotaError,
  isQuotaCooldownActive,
};

const PRODUCTS_CACHE_KEY = 'git_varieties_cache_products';
const CATEGORIES_CACHE_KEY = 'git_varieties_cache_categories';
const SETTINGS_CACHE_KEY = 'git_varieties_cache_settings';
const ADMIN_ORDERS_CACHE_KEY = 'git_varieties_cache_admin_orders';
const CUSTOMERS_CACHE_KEY = 'git_varieties_cache_customers';
const PRODUCTS_TTL_MS = 5 * 60 * 1000;
const CATEGORIES_TTL_MS = 10 * 60 * 1000;
const SETTINGS_TTL_MS = 10 * 60 * 1000;
const ORDERS_TTL_MS = 2 * 60 * 1000;
const CUSTOMERS_TTL_MS = 5 * 60 * 1000;
const SAVED_TTL_MS = 3 * 60 * 1000;
const PROFILE_TTL_MS = 5 * 60 * 1000;

let hasRunStartupConnectionCheck = false;

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback to default persistence if storage is restricted
});
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (isFirestoreQuotaError(error)) {
    markQuotaCooldown();
    throw new Error(
      'Firestore free-tier daily quota exceeded. Using local store data until daily reset at midnight Pacific.'
    );
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  if (hasRunStartupConnectionCheck || isQuotaCooldownActive()) return;
  hasRunStartupConnectionCheck = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      markQuotaCooldown();
      return;
    }
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function isVerifiedAdmin(user: User | null): boolean {
  return Boolean(
    user?.email && user.email.toLowerCase().trim() === ADMIN_EMAIL
  );
}

export function formatFirebaseAuthError(
  error: unknown,
  mode: 'signin' | 'signup' | 'reset' | 'google' = 'signin'
): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please Sign In instead.';
    case 'auth/user-not-found':
      return mode === 'reset'
        ? 'No account found with this email address.'
        : 'Account not found with this email. Please Create Account.';
    case 'auth/wrong-password':
      return 'Incorrect password. Please try again or tap Forgot Password.';
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return 'Incorrect email or password. Double-check your details or create an account.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment or reset your password.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Email/Password).';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing sign-in.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection and try again.';
    default:
      if (error instanceof Error && error.message) {
        return error.message;
      }
      return 'Authentication failed. Please try again.';
  }
}

export async function signUpWithEmailPassword(input: {
  name: string;
  phone: string;
  email: string;
  password: string;
}): Promise<User> {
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

  try {
    const credential = await createUserWithEmailAndPassword(
      auth,
      normalizedEmail,
      input.password
    );
    await updateProfile(credential.user, { displayName: cleanName });
    try {
      await saveUserProfile({
        uid: credential.user.uid,
        name: cleanName,
        phone: cleanPhone,
        email: normalizedEmail,
      });
    } catch {
      // Do not block sign-up completion if Firestore profile sync hits transient network error
    }
    void sendEmailVerification(credential.user).catch(() => {
      // Non-fatal if verification email rate-limited or unsupported
    });
    return credential.user;
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error, 'signup'));
  }
}

export async function signInWithEmailPassword(
  emailInput: string,
  passwordInput: string
): Promise<User> {
  const normalizedEmail = emailInput.trim().toLowerCase().slice(0, 150);
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('Please enter a valid Email Address.');
  }
  if (!passwordInput) {
    throw new Error('Please enter your password.');
  }

  try {
    const credential = await signInWithEmailAndPassword(
      auth,
      normalizedEmail,
      passwordInput
    );
    return credential.user;
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error, 'signin'));
  }
}

export async function sendPasswordReset(emailInput: string): Promise<void> {
  const normalizedEmail = emailInput.trim().toLowerCase().slice(0, 150);
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('Please enter your Email Address first.');
  }
  try {
    await sendPasswordResetEmail(auth, normalizedEmail);
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error, 'reset'));
  }
}

export async function sendVerificationToUser(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function signInWithGoogleAccount(): Promise<User> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const firebaseUser = result.user;
    try {
      const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
      if (!snap.exists()) {
        await saveUserProfile({
          uid: firebaseUser.uid,
          name: firebaseUser.displayName || 'Valued Customer',
          phone: firebaseUser.phoneNumber || '',
          email: (firebaseUser.email || '').trim().toLowerCase(),
        });
      }
    } catch {
      // Non-fatal if profile doc bootstrap fails
    }
    return firebaseUser;
  } catch (error) {
    throw new Error(formatFirebaseAuthError(error, 'google'));
  }
}

export async function signInAdminWithGoogle(): Promise<User> {
  return signInWithGoogleAccount();
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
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
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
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

export async function fetchCatalogProducts(
  forceRefresh = false
): Promise<Product[]> {
  if (!forceRefresh) {
    const fresh = readCachedEntry<Product[]>(PRODUCTS_CACHE_KEY, PRODUCTS_TTL_MS);
    if (fresh) return fresh;
  }
  if (isQuotaCooldownActive()) {
    return readCachedEntry<Product[]>(PRODUCTS_CACHE_KEY, PRODUCTS_TTL_MS, true) ?? [];
  }

  const path = 'products';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      const rawOld =
        typeof data.oldPriceNgn === 'number' && data.oldPriceNgn > 0
          ? data.oldPriceNgn
          : undefined;
      const rawSub =
        typeof data.subCategory === 'string' && data.subCategory.trim()
          ? data.subCategory.trim()
          : undefined;
      const rawSizes =
        typeof data.sizes === 'string' && data.sizes.trim()
          ? data.sizes.trim()
          : undefined;
      const rawStockQty =
        typeof data.stockQty === 'number' && data.stockQty >= 0
          ? Math.round(data.stockQty)
          : undefined;
      const reviews = parseProductReviews(data.reviews);
      const primaryUrl = String(data.imageUrl ?? '');
      const parsedGallery = Array.isArray(data.imageUrls)
        ? normalizeImageUrls(
            primaryUrl,
            data.imageUrls.map((u) => String(u ?? ''))
          )
        : normalizeImageUrls(primaryUrl);
      return {
        id: docSnap.id,
        name: String(data.name ?? ''),
        category: normalizeCategory(data.category),
        subCategory: rawSub,
        sizes: rawSizes,
        priceNgn: Number(data.priceNgn ?? 0),
        oldPriceNgn: rawOld,
        description: String(data.description ?? ''),
        imageUrl: parsedGallery[0] || primaryUrl,
        imageUrls: parsedGallery.length > 0 ? parsedGallery : undefined,
        inStock: Boolean(data.inStock ?? true),
        stockQty: rawStockQty,
        featured: Boolean(data.featured ?? false),
        reviews: reviews.length > 0 ? reviews : undefined,
      };
    });
    writeCachedEntry(PRODUCTS_CACHE_KEY, list);
    return list;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      markQuotaCooldown();
      return readCachedEntry<Product[]>(PRODUCTS_CACHE_KEY, PRODUCTS_TTL_MS, true) ?? [];
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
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
  const path = `products/${safeId}`;
  try {
    await updateDoc(doc(db, 'products', safeId), {
      reviews: nextReviews,
      updatedAt: serverTimestamp(),
    });
    invalidateCachedEntry(PRODUCTS_CACHE_KEY);
    return nextReviews;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createProductInStore(input: ProductInput): Promise<Product> {
  const sanitized = sanitizeProductInput(input);
  const id = generateSafeId('prod');
  const path = `products/${id}`;
  try {
    await setDoc(doc(db, 'products', id), {
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    invalidateCachedEntry(PRODUCTS_CACHE_KEY);
    return {
      id,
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
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProductInStore(
  productId: string,
  input: ProductInput
): Promise<Product> {
  const sanitized = sanitizeProductInput(input);
  const safeId = productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `products/${safeId}`;
  try {
    await updateDoc(doc(db, 'products', safeId), {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
    invalidateCachedEntry(PRODUCTS_CACHE_KEY);
    return {
      id: safeId,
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
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProductFromStore(productId: string): Promise<void> {
  const safeId = productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `products/${safeId}`;
  try {
    await deleteDoc(doc(db, 'products', safeId));
    invalidateCachedEntry(PRODUCTS_CACHE_KEY);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedStarterCatalog(
  sourceItems: Product[] = INITIAL_PRODUCTS
): Promise<Product[]> {
  const path = 'products';
  try {
    const batch = writeBatch(db);
    const created: Product[] = [];
    for (const item of sourceItems.slice(0, 30)) {
      const id = item.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
      const docRef = doc(db, 'products', id);
      const stockQty =
        typeof item.stockQty === 'number' && item.stockQty >= 0
          ? Math.round(item.stockQty)
          : null;
      const gallery = normalizeImageUrls(item.imageUrl, item.imageUrls);
      const payload = {
        name: item.name.slice(0, 100),
        category: normalizeCategory(item.category),
        subCategory: item.subCategory ? item.subCategory.trim().slice(0, 80) : null,
        sizes: item.sizes ? item.sizes.trim().slice(0, 100) : null,
        priceNgn: Math.max(1, Math.round(item.priceNgn)),
        oldPriceNgn:
          item.oldPriceNgn && item.oldPriceNgn > 0
            ? Math.round(item.oldPriceNgn)
            : null,
        description: item.description.slice(0, 500),
        imageUrl: gallery[0] || item.imageUrl.slice(0, 750000),
        imageUrls: gallery.length > 0 ? gallery : null,
        inStock: item.inStock,
        stockQty,
        featured: item.featured,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(docRef, payload);
      created.push({
        id,
        name: payload.name,
        category: payload.category,
        subCategory: payload.subCategory ?? undefined,
        sizes: payload.sizes ?? undefined,
        priceNgn: payload.priceNgn,
        oldPriceNgn: payload.oldPriceNgn ?? undefined,
        description: payload.description,
        imageUrl: payload.imageUrl,
        imageUrls: payload.imageUrls ?? undefined,
        inStock: payload.inStock,
        stockQty: payload.stockQty ?? undefined,
        featured: payload.featured,
      });
    }
    await batch.commit();
    writeCachedEntry(PRODUCTS_CACHE_KEY, created);
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/* ======================== CATEGORIES FIRESTORE ======================== */

export async function fetchStoreCategories(
  forceRefresh = false
): Promise<CategoryShowcaseItem[]> {
  if (!forceRefresh) {
    const fresh = readCachedEntry<CategoryShowcaseItem[]>(
      CATEGORIES_CACHE_KEY,
      CATEGORIES_TTL_MS
    );
    if (fresh) return fresh;
  }
  if (isQuotaCooldownActive()) {
    return (
      readCachedEntry<CategoryShowcaseItem[]>(
        CATEGORIES_CACHE_KEY,
        CATEGORIES_TTL_MS,
        true
      ) ?? []
    );
  }

  const path = 'categories';
  try {
    const q = query(
      collection(db, path),
      orderBy('sortOrder', 'asc'),
      limit(30)
    );
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        category: String(data.category ?? ''),
        shortLabel: String(data.shortLabel ?? data.category ?? ''),
        subtitle: String(data.subtitle ?? ''),
        imageUrl: String(data.imageUrl ?? DEFAULT_CATEGORY_SHOWCASE[0].imageUrl),
        sortOrder: Number(data.sortOrder ?? 0),
      };
    });
    writeCachedEntry(CATEGORIES_CACHE_KEY, list);
    return list;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      markQuotaCooldown();
      return (
        readCachedEntry<CategoryShowcaseItem[]>(
          CATEGORIES_CACHE_KEY,
          CATEGORIES_TTL_MS,
          true
        ) ?? []
      );
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function seedDefaultCategoriesToStore(
  items: CategoryShowcaseItem[] = DEFAULT_CATEGORY_SHOWCASE
): Promise<CategoryShowcaseItem[]> {
  const path = 'categories';
  try {
    const batch = writeBatch(db);
    const saved: CategoryShowcaseItem[] = [];
    items.forEach((cat, idx) => {
      const id =
        (cat.id || generateSafeId('cat'))
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 128) || `cat-${idx}`;
      const category = cat.category.trim().slice(0, 80);
      const shortLabel = (cat.shortLabel || category).trim().slice(0, 60);
      const subtitle = cat.subtitle.trim().slice(0, 200);
      const imageUrl = (cat.imageUrl || DEFAULT_CATEGORY_SHOWCASE[0].imageUrl)
        .trim()
        .slice(0, 750000);
      const sortOrder = typeof cat.sortOrder === 'number' ? cat.sortOrder : idx;
      batch.set(doc(db, 'categories', id), {
        category,
        shortLabel,
        subtitle,
        imageUrl,
        sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      saved.push({ id, category, shortLabel, subtitle, imageUrl, sortOrder });
    });
    await batch.commit();
    writeCachedEntry(CATEGORIES_CACHE_KEY, saved);
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertCategoryInStore(
  cat: CategoryShowcaseItem,
  isNew: boolean
): Promise<CategoryShowcaseItem> {
  const id = isNew
    ? generateSafeId('cat')
    : (cat.id || generateSafeId('cat')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `categories/${id}`;
  const category = cat.category.trim().slice(0, 80);
  if (!category) throw new Error('Category name is required.');
  const shortLabel = (cat.shortLabel || category).trim().slice(0, 60);
  const subtitle = cat.subtitle.trim().slice(0, 200);
  const imageUrl = (cat.imageUrl || DEFAULT_CATEGORY_SHOWCASE[0].imageUrl)
    .trim()
    .slice(0, 750000);
  const sortOrder = typeof cat.sortOrder === 'number' ? cat.sortOrder : 0;

  try {
    if (isNew) {
      await setDoc(doc(db, 'categories', id), {
        category,
        shortLabel,
        subtitle,
        imageUrl,
        sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'categories', id), {
        category,
        shortLabel,
        subtitle,
        imageUrl,
        sortOrder,
        updatedAt: serverTimestamp(),
      });
    }
    invalidateCachedEntry(CATEGORIES_CACHE_KEY);
    return { id, category, shortLabel, subtitle, imageUrl, sortOrder };
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCategoryFromStore(categoryId: string): Promise<void> {
  const safeId = categoryId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `categories/${safeId}`;
  try {
    await deleteDoc(doc(db, 'categories', safeId));
    invalidateCachedEntry(CATEGORIES_CACHE_KEY);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function renameCategoryInProductsInStore(
  oldCategory: string,
  newCategory: string
): Promise<void> {
  const path = 'products';
  try {
    const q = query(
      collection(db, path),
      where('category', '==', oldCategory),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((docSnap) => {
      batch.update(docSnap.ref, {
        category: newCategory.trim().slice(0, 80),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    invalidateCachedEntry(PRODUCTS_CACHE_KEY);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/* ======================== STORE SETTINGS FIRESTORE ======================== */

export async function fetchStoreSettings(
  forceRefresh = false
): Promise<StoreSettings | null> {
  if (!forceRefresh) {
    const fresh = readCachedEntry<StoreSettings>(
      SETTINGS_CACHE_KEY,
      SETTINGS_TTL_MS
    );
    if (fresh) return fresh;
  }
  if (isQuotaCooldownActive()) {
    return readCachedEntry<StoreSettings>(
      SETTINGS_CACHE_KEY,
      SETTINGS_TTL_MS,
      true
    );
  }

  const path = 'storeConfig/settings';
  try {
    const snap = await getDoc(doc(db, 'storeConfig', 'settings'));
    if (!snap.exists()) return null;
    const data = snap.data();
    const resolved: StoreSettings = {
      brandName: String(data.brandName ?? DEFAULT_STORE_SETTINGS.brandName),
      tagline: String(data.tagline ?? DEFAULT_STORE_SETTINGS.tagline),
      address: String(data.address ?? DEFAULT_STORE_SETTINGS.address),
      phones:
        Array.isArray(data.phones) && data.phones.length > 0
          ? data.phones.map((p) => String(p))
          : DEFAULT_STORE_SETTINGS.phones,
      whatsappNumberDisplay: String(
        data.whatsappNumberDisplay ?? DEFAULT_STORE_SETTINGS.whatsappNumberDisplay
      ),
      whatsappUrl: String(
        data.whatsappUrl ?? DEFAULT_STORE_SETTINGS.whatsappUrl
      ),
      paymentMethod: String(
        data.paymentMethod ?? DEFAULT_STORE_SETTINGS.paymentMethod
      ),
      accountNumber: String(
        data.accountNumber ?? DEFAULT_STORE_SETTINGS.accountNumber
      ),
      accountName: String(
        data.accountName ?? DEFAULT_STORE_SETTINGS.accountName
      ),
      bankName: String(data.bankName ?? DEFAULT_STORE_SETTINGS.bankName),
      paymentInstruction: String(
        data.paymentInstruction ?? DEFAULT_STORE_SETTINGS.paymentInstruction
      ),
      facebookName: String(
        data.facebookName ?? DEFAULT_STORE_SETTINGS.facebookName
      ),
      facebookUrl: String(
        data.facebookUrl ?? DEFAULT_STORE_SETTINGS.facebookUrl
      ),
      tiktokHandles:
        Array.isArray(data.tiktokHandles) && data.tiktokHandles.length > 0
          ? data.tiktokHandles.map((t) => String(t))
          : DEFAULT_STORE_SETTINGS.tiktokHandles,
      deliveryLocations:
        Array.isArray(data.deliveryLocations) && data.deliveryLocations.length > 0
          ? (data.deliveryLocations as DeliveryZoneOption[]).map((d) => ({
              location: String(d.location ?? ''),
              feeNgn: Math.max(0, Number(d.feeNgn ?? 0)),
              defaultState: String(d.defaultState ?? 'Lagos'),
            }))
          : DEFAULT_STORE_SETTINGS.deliveryLocations,
    };
    writeCachedEntry(SETTINGS_CACHE_KEY, resolved);
    return resolved;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      markQuotaCooldown();
      return readCachedEntry<StoreSettings>(
        SETTINGS_CACHE_KEY,
        SETTINGS_TTL_MS,
        true
      );
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveStoreSettingsToStore(
  input: StoreSettings
): Promise<StoreSettings> {
  const path = 'storeConfig/settings';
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

  const whatsappNumberDisplay = input.whatsappNumberDisplay.trim().slice(0, 30) || cleanPhones[0];
  const normalized: StoreSettings = {
    brandName: input.brandName.trim().slice(0, 120) || DEFAULT_STORE_SETTINGS.brandName,
    tagline: input.tagline.trim().slice(0, 120) || DEFAULT_STORE_SETTINGS.tagline,
    address: input.address.trim().slice(0, 250) || DEFAULT_STORE_SETTINGS.address,
    phones: cleanPhones,
    whatsappNumberDisplay,
    whatsappUrl: buildWhatsAppUrlFromDisplay(whatsappNumberDisplay),
    paymentMethod: input.paymentMethod.trim().slice(0, 60) || 'BANK TRANSFER',
    accountNumber: input.accountNumber.trim().slice(0, 30) || DEFAULT_STORE_SETTINGS.accountNumber,
    accountName: input.accountName.trim().slice(0, 120) || DEFAULT_STORE_SETTINGS.accountName,
    bankName: input.bankName.trim().slice(0, 80) || DEFAULT_STORE_SETTINGS.bankName,
    paymentInstruction:
      input.paymentInstruction.trim().slice(0, 300) ||
      DEFAULT_STORE_SETTINGS.paymentInstruction,
    facebookName: input.facebookName.trim().slice(0, 120) || DEFAULT_STORE_SETTINGS.facebookName,
    facebookUrl: input.facebookUrl.trim().slice(0, 300) || DEFAULT_STORE_SETTINGS.facebookUrl,
    tiktokHandles: cleanTiktok,
    deliveryLocations: cleanZones,
  };

  try {
    await setDoc(doc(db, 'storeConfig', 'settings'), {
      ...normalized,
      updatedAt: serverTimestamp(),
    });
    writeCachedEntry(SETTINGS_CACHE_KEY, normalized);
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/* ======================== ORDERS FIRESTORE ======================== */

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
    productId: item.productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'item',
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

  const customerId = auth.currentUser?.uid ?? '';
  const orderId = generateSafeId('ord');
  const shortCode = Math.floor(1000 + Math.random() * 9000);
  const orderNumber = `GV-${shortCode}`;
  const path = `orders/${orderId}`;

  try {
    await setDoc(doc(db, 'orders', orderId), {
      orderNumber,
      customerId,
      customerName,
      customerPhone,
      state,
      deliveryAddress,
      deliveryLocation: input.deliveryLocation.trim().slice(0, 120),
      deliveryNote,
      items,
      subtotalNgn,
      deliveryFeeNgn,
      totalNgn,
      receiptDataUrl,
      receiptFileName,
      hasConfirmedTransfer: true,
      status: 'Pending Verification',
      adminSeen: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: orderId,
      orderNumber,
      customerId,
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
      status: 'Pending Verification',
      adminSeen: false,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function mapOrderDoc(id: string, data: Record<string, unknown>): Order {
  const ts = data.createdAt as Timestamp | undefined;
  return {
    id,
    orderNumber: String(data.orderNumber ?? id),
    customerId: String(data.customerId ?? ''),
    customerName: String(data.customerName ?? ''),
    customerPhone: String(data.customerPhone ?? ''),
    state: String(data.state ?? 'Lagos'),
    deliveryAddress: String(data.deliveryAddress ?? ''),
    deliveryLocation: String(
      data.deliveryLocation ??
        data.lagosZone ??
        'Lagos - Mainland (Ikeja / Surulere / Yaba)'
    ),
    deliveryNote: String(data.deliveryNote ?? ''),
    items: Array.isArray(data.items) ? (data.items as OrderItem[]) : [],
    subtotalNgn: Number(data.subtotalNgn ?? 0),
    deliveryFeeNgn: Number(data.deliveryFeeNgn ?? 0),
    totalNgn: Number(data.totalNgn ?? 0),
    receiptDataUrl: String(data.receiptDataUrl ?? ''),
    receiptFileName: String(data.receiptFileName ?? ''),
    hasConfirmedTransfer: Boolean(data.hasConfirmedTransfer ?? true),
    status: (data.status as OrderStatus) ?? 'Pending Verification',
    adminSeen: typeof data.adminSeen === 'boolean' ? data.adminSeen : undefined,
    createdAt: ts && typeof ts.toDate === 'function' ? ts.toDate() : undefined,
  };
}

export async function fetchAllOrders(forceRefresh = false): Promise<Order[]> {
  if (!forceRefresh) {
    const fresh = readCachedEntry<Order[]>(ADMIN_ORDERS_CACHE_KEY, ORDERS_TTL_MS);
    if (fresh) {
      return fresh.map((o) => ({
        ...o,
        createdAt: o.createdAt ? new Date(o.createdAt) : undefined,
      }));
    }
  }
  if (isQuotaCooldownActive()) {
    const stale =
      readCachedEntry<Order[]>(ADMIN_ORDERS_CACHE_KEY, ORDERS_TTL_MS, true) ?? [];
    return stale.map((o) => ({
      ...o,
      createdAt: o.createdAt ? new Date(o.createdAt) : undefined,
    }));
  }

  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((docSnap) =>
      mapOrderDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
    );
    writeCachedEntry(ADMIN_ORDERS_CACHE_KEY, list);
    return list;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      markQuotaCooldown();
      const stale =
        readCachedEntry<Order[]>(ADMIN_ORDERS_CACHE_KEY, ORDERS_TTL_MS, true) ?? [];
      return stale.map((o) => ({
        ...o,
        createdAt: o.createdAt ? new Date(o.createdAt) : undefined,
      }));
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserOrders(uid: string): Promise<Order[]> {
  const cacheKey = `git_varieties_cache_user_orders_${uid}`;
  const fresh = readCachedEntry<Order[]>(cacheKey, ORDERS_TTL_MS);
  if (fresh) {
    return fresh.map((o) => ({
      ...o,
      createdAt: o.createdAt ? new Date(o.createdAt) : undefined,
    }));
  }
  if (isQuotaCooldownActive()) {
    const stale = readCachedEntry<Order[]>(cacheKey, ORDERS_TTL_MS, true) ?? [];
    return stale.map((o) => ({
      ...o,
      createdAt: o.createdAt ? new Date(o.createdAt) : undefined,
    }));
  }

  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      where('customerId', '==', uid),
      limit(30)
    );
    const snapshot = await getDocs(q);
    const results = snapshot.docs
      .map((docSnap) =>
        mapOrderDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
      )
      .sort(
        (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
      );
    writeCachedEntry(cacheKey, results);
    return results;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      markQuotaCooldown();
      const stale = readCachedEntry<Order[]>(cacheKey, ORDERS_TTL_MS, true) ?? [];
      return stale.map((o) => ({
        ...o,
        createdAt: o.createdAt ? new Date(o.createdAt) : undefined,
      }));
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderStatusInStore(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const safeId = orderId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `orders/${safeId}`;
  const orderRef = doc(db, 'orders', safeId);

  try {
    await updateDoc(orderRef, {
      status,
      adminSeen: true,
      updatedAt: serverTimestamp(),
    });
    invalidateCachedEntry(ADMIN_ORDERS_CACHE_KEY);
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';
    if (code === 'not-found') {
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markOrderSeenInStore(orderId: string): Promise<void> {
  const safeId = orderId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `orders/${safeId}`;
  const orderRef = doc(db, 'orders', safeId);

  try {
    await updateDoc(orderRef, {
      adminSeen: true,
      updatedAt: serverTimestamp(),
    });
    invalidateCachedEntry(ADMIN_ORDERS_CACHE_KEY);
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';
    if (code === 'not-found') {
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToAdminOrders(
  onOrders: (orders: Order[]) => void,
  onError?: (err: Error) => void,
  maxDocs = 40
): () => void {
  if (isQuotaCooldownActive()) {
    const stale =
      readCachedEntry<Order[]>(ADMIN_ORDERS_CACHE_KEY, ORDERS_TTL_MS, true) ?? [];
    onOrders(
      stale.map((o) => ({
        ...o,
        createdAt: o.createdAt ? new Date(o.createdAt) : undefined,
      }))
    );
    return () => undefined;
  }

  const path = 'orders';
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(maxDocs)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const mapped = snapshot.docs.map((docSnap) =>
        mapOrderDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      if (maxDocs >= 30) {
        writeCachedEntry(ADMIN_ORDERS_CACHE_KEY, mapped);
      }
      onOrders(mapped);
    },
    (error) => {
      if (isFirestoreQuotaError(error)) {
        markQuotaCooldown();
        const stale =
          readCachedEntry<Order[]>(ADMIN_ORDERS_CACHE_KEY, ORDERS_TTL_MS, true) ?? [];
        onOrders(
          stale.map((o) => ({
            ...o,
            createdAt: o.createdAt ? new Date(o.createdAt) : undefined,
          }))
        );
        return;
      }
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function fetchAllCustomersFromStore(
  forceRefresh = false
): Promise<UserProfile[]> {
  if (!forceRefresh) {
    const fresh = readCachedEntry<UserProfile[]>(
      CUSTOMERS_CACHE_KEY,
      CUSTOMERS_TTL_MS
    );
    if (fresh) {
      return fresh.map((u) => ({
        ...u,
        createdAt: u.createdAt ? new Date(u.createdAt) : undefined,
      }));
    }
  }
  if (isQuotaCooldownActive()) {
    const stale =
      readCachedEntry<UserProfile[]>(
        CUSTOMERS_CACHE_KEY,
        CUSTOMERS_TTL_MS,
        true
      ) ?? [];
    return stale.map((u) => ({
      ...u,
      createdAt: u.createdAt ? new Date(u.createdAt) : undefined,
    }));
  }

  const path = 'users';
  try {
    const q = query(collection(db, path), limit(100));
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      const ts = data.createdAt as Timestamp | undefined;
      return {
        uid: String(data.uid ?? docSnap.id),
        name: String(data.name ?? 'Valued Customer'),
        phone: String(data.phone ?? ''),
        email: String(data.email ?? ''),
        createdAt: ts && typeof ts.toDate === 'function' ? ts.toDate() : undefined,
      };
    });
    writeCachedEntry(CUSTOMERS_CACHE_KEY, list);
    return list;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      markQuotaCooldown();
      const stale =
        readCachedEntry<UserProfile[]>(
          CUSTOMERS_CACHE_KEY,
          CUSTOMERS_TTL_MS,
          true
        ) ?? [];
      return stale.map((u) => ({
        ...u,
        createdAt: u.createdAt ? new Date(u.createdAt) : undefined,
      }));
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserProfile(user: User): Promise<UserProfile> {
  const cacheKey = `git_varieties_cache_profile_${user.uid}`;
  const fresh = readCachedEntry<UserProfile>(cacheKey, PROFILE_TTL_MS);
  if (fresh) return fresh;
  if (isQuotaCooldownActive()) {
    return (
      readCachedEntry<UserProfile>(cacheKey, PROFILE_TTL_MS, true) ?? {
        uid: user.uid,
        name: user.displayName || 'Valued Customer',
        phone: '',
        email: user.email || '',
      }
    );
  }

  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (snap.exists()) {
      const data = snap.data();
      const profile: UserProfile = {
        uid: user.uid,
        name: String(data.name ?? user.displayName ?? 'Valued Customer'),
        phone: String(data.phone ?? ''),
        email: String(data.email ?? user.email ?? ''),
      };
      writeCachedEntry(cacheKey, profile);
      return profile;
    }
    return {
      uid: user.uid,
      name: user.displayName || 'Valued Customer',
      phone: '',
      email: user.email || '',
    };
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      markQuotaCooldown();
      return (
        readCachedEntry<UserProfile>(cacheKey, PROFILE_TTL_MS, true) ?? {
          uid: user.uid,
          name: user.displayName || 'Valued Customer',
          phone: '',
          email: user.email || '',
        }
      );
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(profile: UserProfile): Promise<UserProfile> {
  const path = `users/${profile.uid}`;
  const cleanName = profile.name.trim().slice(0, 100) || 'Valued Customer';
  const cleanPhone = profile.phone.trim().slice(0, 24);
  const cleanEmail =
    profile.email.trim().toLowerCase().slice(0, 150) ||
    auth.currentUser?.email?.trim().toLowerCase().slice(0, 150) ||
    'customer@gitvarieties.com';
  try {
    const ref = doc(db, 'users', profile.uid);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: profile.uid,
        name: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const saved: UserProfile = {
      uid: profile.uid,
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
    };
    writeCachedEntry(`git_varieties_cache_profile_${profile.uid}`, saved);
    invalidateCachedEntry(CUSTOMERS_CACHE_KEY);
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchSavedItems(uid: string): Promise<SavedItem[]> {
  const cacheKey = `git_varieties_cache_saved_${uid}`;
  const fresh = readCachedEntry<SavedItem[]>(cacheKey, SAVED_TTL_MS);
  if (fresh) return fresh;
  if (isQuotaCooldownActive()) {
    return readCachedEntry<SavedItem[]>(cacheKey, SAVED_TTL_MS, true) ?? [];
  }

  const path = `users/${uid}/savedItems`;
  try {
    const q = query(collection(db, path), limit(50));
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        productId: String(data.productId ?? docSnap.id),
        name: String(data.name ?? ''),
        category: normalizeCategory(data.category),
        priceNgn: Number(data.priceNgn ?? 0),
        imageUrl: String(data.imageUrl ?? ''),
      };
    });
    writeCachedEntry(cacheKey, list);
    return list;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      markQuotaCooldown();
      return readCachedEntry<SavedItem[]>(cacheKey, SAVED_TTL_MS, true) ?? [];
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveProductToWishlist(
  uid: string,
  product: Product
): Promise<SavedItem> {
  const safeId = product.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `users/${uid}/savedItems/${safeId}`;
  const payload = {
    productId: safeId,
    name: product.name.trim().slice(0, 100),
    category: normalizeCategory(product.category),
    priceNgn: Math.max(1, Math.round(product.priceNgn)),
    imageUrl: product.imageUrl.trim().slice(0, 750000),
    savedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'savedItems', safeId), payload);
    const item: SavedItem = {
      productId: payload.productId,
      name: payload.name,
      category: payload.category,
      priceNgn: payload.priceNgn,
      imageUrl: payload.imageUrl,
    };
    const cacheKey = `git_varieties_cache_saved_${uid}`;
    const existing = readCachedEntry<SavedItem[]>(cacheKey, SAVED_TTL_MS, true);
    if (existing) {
      writeCachedEntry(cacheKey, [
        item,
        ...existing.filter((s) => s.productId !== item.productId),
      ]);
    }
    return item;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeProductFromWishlist(
  uid: string,
  productId: string
): Promise<void> {
  const safeId = productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `users/${uid}/savedItems/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedItems', safeId));
    const cacheKey = `git_varieties_cache_saved_${uid}`;
    const existing = readCachedEntry<SavedItem[]>(cacheKey, SAVED_TTL_MS, true);
    if (existing) {
      writeCachedEntry(
        cacheKey,
        existing.filter((s) => s.productId !== safeId)
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
