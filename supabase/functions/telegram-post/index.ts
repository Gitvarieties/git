import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const STORE_ADMIN_EMAIL = 'gitvarieties@gmail.com';
const STORE_WHATSAPP_NUMBER = '2349164030736';
const CANONICAL_STORE_ORIGIN = 'https://gitvarieties.com';
const MAX_BODY_BYTES = 3 * 1024 * 1024;
const MAX_TELEGRAM_PHOTO_BYTES = 10 * 1024 * 1024;
const TELEGRAM_TOKEN_RE = /^\d+:[A-Za-z0-9_-]{20,}$/;
const TELEGRAM_CHAT_ID_RE = /^(-?\d+|@[A-Za-z0-9_]{5,})$/;
const DATA_IMAGE_RE =
  /^data:image\/(jpeg|jpg|png|webp|gif);base64,([A-Za-z0-9+/=\r\n]+)$/;

const DEFAULT_ALLOWED_ORIGINS = new Set<string>([
  'https://gitvarieties.com',
  'https://www.gitvarieties.com',
  'https://ais-dev-xntyoyrgd6c53bhrghymid-388105022223.europe-west2.run.app',
  'https://ais-pre-xntyoyrgd6c53bhrghymid-388105022223.europe-west2.run.app',
]);

function cleanEnvSecret(raw: string | undefined): string {
  return (raw ?? '').trim().replace(/^["'[]+|["'\]]+$/g, '').trim();
}

function getCorsHeaders(origin: string | null): Record<string, string> {
  const extra = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowed = new Set<string>([...DEFAULT_ALLOWED_ORIGINS, ...extra]);

  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type',
    Vary: 'Origin',
  };
  if (origin && allowed.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  origin: string | null
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...getCorsHeaders(origin),
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function escapeTelegramHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildProductSlug(id: string, name: string): string {
  const fromName = name
    .trim()
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (fromName) return fromName;
  return (
    id
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  );
}

function parsePriceAmount(raw: unknown): number {
  if (typeof raw === 'number') return Math.round(raw);
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    return cleaned ? Math.round(Number(cleaned)) : NaN;
  }
  return NaN;
}

function resolveSafeProductUrl(raw: unknown, id: string, name: string): string {
  const fallback = `${CANONICAL_STORE_ORIGIN}/product/${encodeURIComponent(
    buildProductSlug(id, name)
  )}`;
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const parsed = new URL(raw.trim());
    const host = parsed.hostname.toLowerCase();
    if (
      parsed.protocol === 'https:' &&
      !parsed.username &&
      !parsed.password &&
      (host === 'gitvarieties.com' || host === 'www.gitvarieties.com')
    ) {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function resolveSafeWhatsAppUrl(raw: unknown, name: string): string {
  const fallback = `https://wa.me/${STORE_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `I want to order ${name}`
  )}`;
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const parsed = new URL(raw.trim());
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'wa.me' &&
      parsed.pathname.replace(/^\/+|\/+$/g, '') === STORE_WHATSAPP_NUMBER
    ) {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function buildTelegramProductCaption(
  name: string,
  priceText: string,
  rawDescription: string
): string {
  const normalizedDesc = rawDescription.replace(/\s+/g, ' ').trim();
  const escapedHeader = `<b>${escapeTelegramHtml(name)}</b>\n\nPrice: ${escapeTelegramHtml(priceText)}`;
  if (!normalizedDesc) {
    return escapedHeader;
  }

  let limit = 200;
  while (limit >= 0) {
    const snippet =
      normalizedDesc.length > limit
        ? `${normalizedDesc.slice(0, limit).trimEnd()}...`
        : normalizedDesc;
    const candidate =
      limit === 0
        ? escapedHeader
        : `${escapedHeader}\n\n${escapeTelegramHtml(snippet)}`;
    if (candidate.length <= 1024) {
      return candidate;
    }
    limit = Math.max(0, limit - 25);
  }
  return escapedHeader;
}

function isDisallowedRemoteHostname(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const parts = ipv4Match.slice(1).map(Number);
    if (parts.some((n) => !Number.isInteger(n) || n > 255)) return true;
    const [a, b] = parts;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }

  if (host.includes(':') || /^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }

  return !host.includes('.');
}

function decodeBase64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function resolveTelegramPhoto(
  rawImageUrl: string
):
  | { kind: 'url'; url: string }
  | { kind: 'blob'; blob: Blob; filename: string }
  | { kind: 'error'; message: string } {
  const trimmed = rawImageUrl.trim();
  if (!trimmed) {
    return {
      kind: 'error',
      message: 'A product image is required to post to Telegram.',
    };
  }

  const dataMatch = trimmed.match(DATA_IMAGE_RE);
  if (dataMatch) {
    const rawExt = dataMatch[1].toLowerCase();
    const mime = rawExt === 'jpg' ? 'image/jpeg' : `image/${rawExt}`;
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    let bytes: Uint8Array;
    try {
      bytes = decodeBase64ToBytes(dataMatch[2]);
    } catch {
      return { kind: 'error', message: 'Product image data is not valid base64.' };
    }
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_TELEGRAM_PHOTO_BYTES) {
      return { kind: 'error', message: 'Product image size is invalid for Telegram.' };
    }
    return {
      kind: 'blob',
      blob: new Blob([bytes.buffer as ArrayBuffer], { type: mime }),
      filename: `product.${ext}`,
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    return {
      kind: 'error',
      message: 'Product image must be an uploaded image or a public HTTPS URL.',
    };
  }

  if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password) {
    return {
      kind: 'error',
      message: 'External product image URL must use HTTPS without credentials.',
    };
  }

  if (isDisallowedRemoteHostname(parsedUrl.hostname)) {
    return { kind: 'error', message: 'Product image URL host is not allowed.' };
  }

  return { kind: 'url', url: parsedUrl.toString() };
}

async function verifyAdmin(
  authHeader: string | null
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Admin sign-in is required.' };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    return { ok: false, status: 401, error: 'Invalid admin session token.' };
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').trim();
  const supabaseAnonKey = (Deno.env.get('SUPABASE_ANON_KEY') ?? '').trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      status: 500,
      error: 'Authentication verification service is not configured.',
    };
  }

  const authClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data?.user) {
    return { ok: false, status: 401, error: 'Session expired. Please sign in again.' };
  }

  const email = (data.user.email ?? '').trim().toLowerCase();
  const emailConfirmed = Boolean(
    data.user.email_confirmed_at ||
      (data.user as { confirmed_at?: string | null }).confirmed_at
  );
  const appMeta = (data.user.app_metadata ?? {}) as Record<string, unknown>;
  const appRole = String(appMeta.role ?? '').trim().toLowerCase();
  const isAdmin =
    (email === STORE_ADMIN_EMAIL && emailConfirmed) ||
    appRole === 'admin' ||
    appRole === 'superadmin' ||
    appRole === 'owner' ||
    appMeta.is_admin === true;

  if (!isAdmin) {
    return { ok: false, status: 403, error: 'Admin permission is required.' };
  }
  return { ok: true };
}

Deno.serve(async (req: Request): Promise<Response> => {
  const origin = req.headers.get('origin');

  if (req.method === 'OPTIONS') {
    const cors = getCorsHeaders(origin);
    if (origin && !cors['Access-Control-Allow-Origin']) {
      return new Response('Origin not allowed', { status: 403, headers: cors });
    }
    return new Response(null, { status: 204, headers: cors });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405, origin);
  }

  const cors = getCorsHeaders(origin);
  if (origin && !cors['Access-Control-Allow-Origin']) {
    return jsonResponse({ error: 'Origin not allowed.' }, 403, origin);
  }

  const authResult = await verifyAdmin(req.headers.get('authorization'));
  if (!authResult.ok) {
    return jsonResponse({ error: authResult.error }, authResult.status, origin);
  }

  const botToken = cleanEnvSecret(Deno.env.get('TELEGRAM_BOT_TOKEN'));
  const channelId = cleanEnvSecret(Deno.env.get('TELEGRAM_CHANNEL_ID'));
  if (!botToken || !channelId) {
    return jsonResponse(
      {
        error:
          'Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL_ID in Supabase Edge Functions -> Secrets.',
      },
      503,
      origin
    );
  }
  if (!TELEGRAM_TOKEN_RE.test(botToken) || !TELEGRAM_CHAT_ID_RE.test(channelId)) {
    return jsonResponse(
      { error: 'Telegram secret values are not in a valid format.' },
      500,
      origin
    );
  }

  const contentLength = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return jsonResponse(
      { error: 'Product image is too large to post to Telegram.' },
      413,
      origin
    );
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return jsonResponse({ error: 'Unable to read request body.' }, 400, origin);
  }
  if (rawText.length > MAX_BODY_BYTES) {
    return jsonResponse(
      { error: 'Product image is too large to post to Telegram.' },
      413,
      origin
    );
  }

  let body: {
    id?: unknown;
    name?: unknown;
    price?: unknown;
    priceNgn?: unknown;
    description?: unknown;
    image_url?: unknown;
    imageUrl?: unknown;
    product_url?: unknown;
    whatsapp_link?: unknown;
  };
  try {
    body = JSON.parse(rawText);
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400, origin);
  }

  const id =
    typeof body?.id === 'string'
      ? body.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128)
      : '';
  const name =
    typeof body?.name === 'string' ? body.name.trim().slice(0, 100) : '';
  if (name.length < 2) {
    return jsonResponse({ error: 'Valid product name is required.' }, 400, origin);
  }

  const priceNgn = parsePriceAmount(body?.priceNgn ?? body?.price);
  if (!Number.isFinite(priceNgn) || priceNgn <= 0 || priceNgn > 50000000) {
    return jsonResponse({ error: 'Valid product price is required.' }, 400, origin);
  }

  const description =
    typeof body?.description === 'string'
      ? body.description.trim().slice(0, 500)
      : '';
  const rawImage = body?.imageUrl ?? body?.image_url;
  const imageUrl = typeof rawImage === 'string' ? rawImage.trim() : '';

  const resolvedPhoto = resolveTelegramPhoto(imageUrl);
  if (resolvedPhoto.kind === 'error') {
    return jsonResponse({ error: resolvedPhoto.message }, 400, origin);
  }

  const priceText = `₦${new Intl.NumberFormat('en-NG').format(priceNgn)}`;
  const caption = buildTelegramProductCaption(name, priceText, description);
  const whatsappUrl = resolveSafeWhatsAppUrl(body?.whatsapp_link, name);
  const productPageUrl = resolveSafeProductUrl(body?.product_url, id, name);
  const replyMarkup = {
    inline_keyboard: [
      [{ text: '🛒 Order on WhatsApp', url: whatsappUrl }],
      [{ text: 'View on Website', url: productPageUrl }],
    ],
  };

  const endpoint = `https://api.telegram.org/bot${botToken}/sendPhoto`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    let tgResponse: Response;
    if (resolvedPhoto.kind === 'blob') {
      const form = new FormData();
      form.append('chat_id', channelId);
      form.append('photo', resolvedPhoto.blob, resolvedPhoto.filename);
      form.append('caption', caption);
      form.append('parse_mode', 'HTML');
      form.append('reply_markup', JSON.stringify(replyMarkup));
      tgResponse = await fetch(endpoint, {
        method: 'POST',
        body: form,
        signal: controller.signal,
      });
    } else {
      tgResponse = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: channelId,
          photo: resolvedPhoto.url,
          caption,
          parse_mode: 'HTML',
          reply_markup: replyMarkup,
        }),
        signal: controller.signal,
      });
    }

    const tgData = (await tgResponse.json().catch(() => null)) as {
      ok?: boolean;
      description?: string;
      result?: { message_id?: number };
    } | null;

    if (!tgResponse.ok || !tgData?.ok) {
      const rawDesc =
        typeof tgData?.description === 'string'
          ? tgData.description
          : 'Telegram rejected the post request.';
      const safeDesc = rawDesc.split(botToken).join('[redacted]').slice(0, 200);
      return jsonResponse({ error: safeDesc }, 502, origin);
    }

    return jsonResponse({ ok: true }, 200, origin);
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return jsonResponse(
      {
        error: isTimeout
          ? 'Telegram request timed out. Please try again.'
          : 'Could not reach Telegram right now.',
      },
      502,
      origin
    );
  } finally {
    clearTimeout(timeout);
  }
});
