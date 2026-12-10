import { formatNaira } from '../data/initialProducts';
import {
  STORE_CONTACT,
  type Product,
  type StoreSettings,
} from '../types';

export const PRODUCT_SHARE_MESSAGE =
  'Check this out from Git Varieties and Essentials Store';

export function getProductSlug(product: Pick<Product, 'id' | 'name'>): string {
  const fromName = product.name
    .trim()
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (fromName) return fromName;
  return product.id
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getAlternativeProductSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function findProductBySlug(
  slug: string,
  products: Product[]
): Product | null {
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    decoded = slug;
  }
  const clean = decoded.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  if (!clean) return null;

  const exactSlugMatch = products.find((p) => getProductSlug(p) === clean);
  if (exactSlugMatch) return exactSlugMatch;

  const altSlugMatch = products.find(
    (p) => getAlternativeProductSlug(p.name) === clean
  );
  if (altSlugMatch) return altSlugMatch;

  const idMatch = products.find((p) => p.id.trim().toLowerCase() === clean);
  if (idMatch) return idMatch;

  const cleanNormalized = clean
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (cleanNormalized) {
    const normalizedMatch = products.find(
      (p) => getProductSlug(p) === cleanNormalized
    );
    if (normalizedMatch) return normalizedMatch;
  }

  return null;
}

export function getProductShareOrigin(): string {
  if (typeof window === 'undefined') {
    return 'https://gitvarieties.com';
  }
  const host = window.location.hostname.toLowerCase();
  if (host === 'gitvarieties.com' || host === 'www.gitvarieties.com') {
    return 'https://gitvarieties.com';
  }
  return window.location.origin;
}

export function getProductShareUrl(product: Pick<Product, 'id' | 'name'>): string {
  const slug = getProductSlug(product);
  return `${getProductShareOrigin()}/product/${encodeURIComponent(slug)}`;
}

export function getAbsoluteProductImageUrl(imageUrl: string): string {
  const trimmed = String(imageUrl ?? '').trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  if (typeof window !== 'undefined') {
    const pathPart = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return `${window.location.origin}${pathPart}`;
  }
  return trimmed;
}

export function buildProductSharePayload(product: Product) {
  const url = getProductShareUrl(product);
  const priceText = formatNaira(product.priceNgn);
  const title = `${product.name} (${priceText})`;
  const text = `${PRODUCT_SHARE_MESSAGE}\n${product.name} — ${priceText}`;
  return {
    title,
    text,
    url,
    priceText,
    imageUrl: getAbsoluteProductImageUrl(product.imageUrl),
    whatsappShareUrl: `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`,
    facebookShareUrl: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
      url
    )}&quote=${encodeURIComponent(text)}`,
    telegramShareUrl: `https://t.me/share/url?url=${encodeURIComponent(
      url
    )}&text=${encodeURIComponent(text)}`,
    smsShareUrl: `sms:?body=${encodeURIComponent(`${text}\n${url}`)}`,
  };
}

export function buildAskQuestionWhatsAppUrl(
  product: Product,
  storeSettings?: StoreSettings
): string {
  const baseUrl = storeSettings?.whatsappUrl || STORE_CONTACT.whatsappUrl;
  const cleanBase = baseUrl.split('?')[0].replace(/\/+$/, '');
  const productUrl = getProductShareUrl(product);
  const msg = `Hello ${
    storeSettings?.brandName || STORE_CONTACT.brandName
  }, I have a question about this product:\n${product.name} (${formatNaira(
    product.priceNgn
  )})\n${productUrl}`;
  return `${cleanBase}?text=${encodeURIComponent(msg)}`;
}

async function tryBuildProductImageFile(
  product: Product
): Promise<File | null> {
  const src = getAbsoluteProductImageUrl(product.imageUrl);
  if (!src || typeof File === 'undefined') return null;

  // Only attempt instant or same-origin/data fetch so transient user gesture is preserved
  const isData = src.startsWith('data:image/');
  const isSameOrigin =
    typeof window !== 'undefined' && src.startsWith(window.location.origin);
  if (!isData && !isSameOrigin) return null;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 450);
  try {
    const res = await fetch(src, { signal: controller.signal });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return null;
    const ext = blob.type.includes('png')
      ? 'png'
      : blob.type.includes('webp')
      ? 'webp'
      : 'jpg';
    const slug = getProductSlug(product) || 'product';
    return new File([blob], `${slug}.${ext}`, { type: blob.type });
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

export type ShareTriggerResult =
  | { status: 'native-shared' }
  | { status: 'cancelled' }
  | { status: 'open-fallback' };

export async function triggerProductShare(
  product: Product
): Promise<ShareTriggerResult> {
  const payload = buildProductSharePayload(product);
  const isCoarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const canUseNativeShare =
    Boolean(nav && typeof nav.share === 'function') &&
    (isCoarsePointer ||
      /Android|iPhone|iPad|iPod|Mobile/i.test(nav?.userAgent ?? ''));

  if (!canUseNativeShare || !nav?.share) {
    return { status: 'open-fallback' };
  }

  try {
    const imageFile = await tryBuildProductImageFile(product);
    if (
      imageFile &&
      typeof nav.canShare === 'function' &&
      nav.canShare({
        files: [imageFile],
        title: payload.title,
        text: payload.text,
        url: payload.url,
      })
    ) {
      await nav.share({
        files: [imageFile],
        title: payload.title,
        text: payload.text,
        url: payload.url,
      });
      return { status: 'native-shared' };
    }

    await nav.share({
      title: payload.title,
      text: payload.text,
      url: payload.url,
    });
    return { status: 'native-shared' };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { status: 'cancelled' };
    }
    return { status: 'open-fallback' };
  }
}
