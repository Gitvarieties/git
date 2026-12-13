export interface OgProductRecord {
  id: string;
  name: string;
  priceNgn: number;
  description: string;
  imageUrl: string;
}

export function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function slugifyProductName(name: string, id = ''): string {
  const fromName = name
    .trim()
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (fromName) return fromName;
  return id
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function altSlugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function matchOgProductBySlug(
  slug: string,
  products: OgProductRecord[]
): OgProductRecord | null {
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    decoded = slug;
  }
  const clean = decoded
    .trim()
    .toLowerCase()
    .replace(/\.(jpe?g|png|webp)$/i, '')
    .replace(/^\/+|\/+$/g, '');
  if (!clean) return null;

  return (
    products.find((p) => slugifyProductName(p.name, p.id) === clean) ||
    products.find((p) => altSlugify(p.name) === clean) ||
    products.find((p) => p.id.trim().toLowerCase() === clean) ||
    products.find(
      (p) =>
        slugifyProductName(p.name, p.id) ===
        clean
          .replace(/&/g, 'and')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
    ) ||
    null
  );
}

export function formatProductOgTags(
  product: OgProductRecord,
  options: {
    shareOrigin: string;
    ogImageUrl: string;
  }
): {
  title: string;
  description: string;
  image: string;
  url: string;
} {
  const safePrice = Number.isFinite(product.priceNgn)
    ? Math.round(product.priceNgn)
    : 0;
  const formattedPrice = new Intl.NumberFormat('en-NG').format(safePrice);
  const title = `${product.name.trim()} - ₦${formattedPrice} | Git Varieties`;

  const cleanDesc = product.description.replace(/\s+/g, ' ').trim().slice(0, 150);
  const description = cleanDesc
    ? `${cleanDesc} - Order now on WhatsApp`
    : `Order ${product.name.trim()} - ₦${formattedPrice} now on WhatsApp`;

  const slug = slugifyProductName(product.name, product.id);
  const origin = options.shareOrigin.replace(/\/+$/, '');
  const url = `${origin}/product/${encodeURIComponent(slug)}?buy_now=true`;

  return {
    title,
    description,
    image: options.ogImageUrl,
    url,
  };
}

export function injectProductOgIntoHtml(
  html: string,
  meta: {
    title: string;
    description: string;
    image: string;
    url: string;
  }
): string {
  const t = escapeHtmlAttribute(meta.title);
  const d = escapeHtmlAttribute(meta.description);
  const img = escapeHtmlAttribute(meta.image);
  const u = escapeHtmlAttribute(meta.url);

  const metaBlock = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    `<meta property="og:type" content="product" />`,
    `<meta property="og:site_name" content="Git Varieties" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:image" content="${img}" />`,
    `<meta property="og:url" content="${u}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`,
    `<meta name="twitter:image" content="${img}" />`,
    `<link rel="canonical" href="${u}" />`,
  ].join('\n    ');

  // Strip existing title, description, og:*, twitter:*, canonical tags so crawlers always see one clean set
  const cleaned = html
    .replace(/<title>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta[^>]+name=["']description["'][^>]*>/gi, '')
    .replace(/<meta[^>]+property=["']og:[^"']+["'][^>]*>/gi, '')
    .replace(/<meta[^>]+name=["']twitter:[^"']+["'][^>]*>/gi, '')
    .replace(/<link[^>]+rel=["']canonical["'][^>]*>/gi, '');

  return cleaned.replace(
    /<meta\s+name=["']viewport["'][^>]*>/i,
    (match) => `${match}\n    ${metaBlock}`
  );
}

export function decodeBase64DataImage(
  rawUrl: string
): { mime: string; ext: string; buffer: Uint8Array } | null {
  const match = rawUrl
    .trim()
    .match(/^data:image\/(jpeg|jpg|png|webp|gif);base64,([A-Za-z0-9+/=\r\n]+)$/i);
  if (!match) return null;
  const rawExt = match[1].toLowerCase();
  const mime = rawExt === 'jpg' ? 'image/jpeg' : `image/${rawExt}`;
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const binary = atob(match[2].replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.length > 0 ? { mime, ext, buffer: bytes } : null;
}

export function normalizeSupabaseProductRow(
  row: Record<string, unknown>
): OgProductRecord | null {
  const name = String(row.name ?? row.title ?? '').trim();
  if (!name) return null;
  const id = String(row.id ?? '').trim();
  const priceNgn = Number(row.priceNgn ?? row.price_ngn ?? row.price ?? 0);
  const description = String(row.description ?? '').trim();

  let imageUrl = String(
    row.imageUrl ?? row.image_url ?? row.image ?? ''
  ).trim();
  if (!imageUrl || imageUrl.startsWith('__video__:')) {
    const rawList = Array.isArray(row.images)
      ? row.images
      : Array.isArray(row.imageUrls)
      ? row.imageUrls
      : [];
    const firstImg = rawList
      .map((item) => String(item ?? '').trim())
      .find((u) => u && !u.startsWith('__video__:'));
    if (firstImg) imageUrl = firstImg;
  }

  return { id, name, priceNgn, description, imageUrl };
}
