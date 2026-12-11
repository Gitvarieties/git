import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './src/lib/supabase.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const STORE_ADMIN_EMAIL = 'gitvarieties@gmail.com';
const STORE_WHATSAPP_NUMBER = '2349164030736';
const CANONICAL_STORE_ORIGIN = 'https://gitvarieties.com';
const MAX_TELEGRAM_PHOTO_BYTES = 10 * 1024 * 1024;
const TELEGRAM_TOKEN_RE = /^\d+:[A-Za-z0-9_-]{20,}$/;
const TELEGRAM_CHAT_ID_RE = /^(-?\d+|@[A-Za-z0-9_]{5,})$/;
const DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp|gif);base64,([A-Za-z0-9+/=\r\n]+)$/;
const SAFE_ASSET_FILENAME_RE = /^[A-Za-z0-9_.-]+\.(jpe?g|png|webp)$/i;

function escapeTelegramHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildServerProductSlug(id: string, name: string): string {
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

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const parts = host.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n))) return true;
    const [a, b] = parts;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    ) {
      return true;
    }
    return false;
  }

  if (ipVersion === 6) {
    if (
      host === '::1' ||
      host === '::' ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80:') ||
      host.startsWith('::ffff:')
    ) {
      return true;
    }
    return false;
  }

  // Block shorthand integer/hex IP notations (e.g. 2130706433, 0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }

  return !host.includes('.');
}

function resolveTelegramPhoto(
  rawImageUrl: string
):
  | { kind: 'url'; url: string }
  | { kind: 'blob'; blob: Blob; filename: string }
  | { kind: 'error'; message: string } {
  const trimmed = rawImageUrl.trim();
  if (!trimmed) {
    return { kind: 'error', message: 'A product image is required to post to Telegram.' };
  }

  const dataMatch = trimmed.match(DATA_IMAGE_RE);
  if (dataMatch) {
    const rawExt = dataMatch[1].toLowerCase();
    const mime = rawExt === 'jpg' ? 'image/jpeg' : `image/${rawExt}`;
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    const buffer = Buffer.from(dataMatch[2].replace(/\s+/g, ''), 'base64');
    if (buffer.length === 0 || buffer.length > MAX_TELEGRAM_PHOTO_BYTES) {
      return { kind: 'error', message: 'Product image size is invalid for Telegram.' };
    }
    return {
      kind: 'blob',
      blob: new Blob([buffer], { type: mime }),
      filename: `product.${ext}`,
    };
  }

  const cleanPath = trimmed.split(/[?#]/)[0];
  if (cleanPath.startsWith('/src/assets/images/') || cleanPath.startsWith('/assets/')) {
    const isSrcAsset = cleanPath.startsWith('/src/assets/images/');
    const prefix = isSrcAsset ? '/src/assets/images/' : '/assets/';
    const filename = cleanPath.slice(prefix.length);
    if (!SAFE_ASSET_FILENAME_RE.test(filename)) {
      return { kind: 'error', message: 'Invalid local product image path.' };
    }
    const baseDir = isSrcAsset
      ? path.resolve(__dirname, 'src', 'assets', 'images')
      : path.resolve(__dirname, 'dist', 'assets');
    const resolvedPath = path.resolve(baseDir, filename);
    if (!resolvedPath.startsWith(baseDir + path.sep)) {
      return { kind: 'error', message: 'Invalid local product image path.' };
    }
    if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
      return { kind: 'error', message: 'Local product image file was not found.' };
    }
    const realBaseDir = fs.realpathSync(baseDir);
    const realFilePath = fs.realpathSync(resolvedPath);
    if (!realFilePath.startsWith(realBaseDir + path.sep)) {
      return { kind: 'error', message: 'Invalid local product image path.' };
    }
    const buffer = fs.readFileSync(realFilePath);
    if (buffer.length === 0 || buffer.length > MAX_TELEGRAM_PHOTO_BYTES) {
      return { kind: 'error', message: 'Product image size is invalid for Telegram.' };
    }
    const lower = filename.toLowerCase();
    const mime = lower.endsWith('.png')
      ? 'image/png'
      : lower.endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg';
    return {
      kind: 'blob',
      blob: new Blob([buffer], { type: mime }),
      filename,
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
      message: 'External product image URL must use HTTPS without embedded credentials.',
    };
  }

  if (isDisallowedRemoteHostname(parsedUrl.hostname)) {
    return {
      kind: 'error',
      message: 'Product image URL host is not allowed.',
    };
  }

  return { kind: 'url', url: parsedUrl.toString() };
}

async function verifySupabaseAdminRequest(
  authHeader: string | undefined
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Admin sign-in is required.' };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    return { ok: false, status: 401, error: 'Invalid admin session token.' };
  }

  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    SUPABASE_URL
  ).trim();
  const supabaseAnonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    SUPABASE_ANON_KEY
  ).trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      status: 500,
      error: 'Authentication verification service is not configured.',
    };
  }

  try {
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
  } catch {
    return { ok: false, status: 401, error: 'Unable to verify admin session.' };
  }
}

interface ChatHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

interface CatalogSummaryItem {
  name: string;
  category: string;
  priceNgn: number;
  inStock: boolean;
}

async function startServer() {
  const app = express();

  const allowedTelegramOrigins = new Set<string>([
    'https://gitvarieties.com',
    'https://www.gitvarieties.com',
  ]);
  const applyTelegramCors = (
    req: express.Request,
    res: express.Response
  ): boolean => {
    const origin = req.headers.origin;
    if (!origin) return true;
    const hostHeader = (
      (req.headers['x-forwarded-host'] as string | undefined) ||
      req.headers.host ||
      ''
    )
      .split(',')[0]
      .trim()
      .toLowerCase();
    let isSameHost = false;
    try {
      isSameHost = new URL(origin).host.toLowerCase() === hostHeader;
    } catch {
      return false;
    }
    if (isSameHost || allowedTelegramOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Vary', 'Origin');
      return true;
    }
    return false;
  };

  app.options('/api/telegram/post-product', (req, res) => {
    if (!applyTelegramCors(req, res)) {
      res.status(403).json({ error: 'Origin not allowed.' });
      return;
    }
    res.sendStatus(204);
  });

  const telegramJsonParser = express.json({ limit: '3mb' });

  // Route-scoped 3MB parser returning JSON errors (never HTML) so uploaded product photos post cleanly to Telegram sendPhoto
  app.post(
    '/api/telegram/post-product',
    (req, res, next) => {
      if (!applyTelegramCors(req, res)) {
        res.status(403).json({ error: 'Origin not allowed.' });
        return;
      }
      telegramJsonParser(req, res, (err) => {
        if (err) {
          const status =
            typeof (err as { status?: unknown }).status === 'number'
              ? (err as { status: number }).status
              : 400;
          res.status(status).json({
            error:
              status === 413
                ? 'Product image is too large to post to Telegram.'
                : 'Invalid JSON request body.',
          });
          return;
        }
        next();
      });
    },
    async (req, res) => {
      const authResult = await verifySupabaseAdminRequest(
        req.headers.authorization
      );
      if (authResult.ok === false) {
        res.status(authResult.status).json({ error: authResult.error });
        return;
      }

      const botToken = (process.env.TELEGRAM_BOT_TOKEN ?? '')
        .trim()
        .replace(/^["'[]+|["'\]]+$/g, '')
        .trim();
      const channelId = (process.env.TELEGRAM_CHANNEL_ID ?? '')
        .trim()
        .replace(/^["'[]+|["'\]]+$/g, '')
        .trim();
      if (!botToken || !channelId) {
        res.status(503).json({
          error:
            'Telegram is not configured yet. Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL_ID in Settings -> Secrets.',
        });
        return;
      }
      if (
        !TELEGRAM_TOKEN_RE.test(botToken) ||
        !TELEGRAM_CHAT_ID_RE.test(channelId)
      ) {
        res.status(500).json({
          error: 'Telegram environment variables are not in a valid format.',
        });
        return;
      }

      const body = req.body as {
        id?: unknown;
        name?: unknown;
        priceNgn?: unknown;
        description?: unknown;
        imageUrl?: unknown;
      };

      const id =
        typeof body?.id === 'string'
          ? body.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128)
          : '';
      const name =
        typeof body?.name === 'string' ? body.name.trim().slice(0, 100) : '';
      if (name.length < 2) {
        res.status(400).json({ error: 'Valid product name is required.' });
        return;
      }

      const priceNgn = Math.round(Number(body?.priceNgn));
      if (!Number.isFinite(priceNgn) || priceNgn <= 0 || priceNgn > 50000000) {
        res.status(400).json({ error: 'Valid product price is required.' });
        return;
      }

      const description =
        typeof body?.description === 'string'
          ? body.description.trim().slice(0, 500)
          : '';
      const imageUrl =
        typeof body?.imageUrl === 'string' ? body.imageUrl.trim() : '';

      const resolvedPhoto = resolveTelegramPhoto(imageUrl);
      if (resolvedPhoto.kind === 'error') {
        res.status(400).json({ error: resolvedPhoto.message });
        return;
      }

      const priceText = `₦${new Intl.NumberFormat('en-NG').format(priceNgn)}`;
      const caption = buildTelegramProductCaption(name, priceText, description);
      const slug = buildServerProductSlug(id, name);
      const whatsappUrl = `https://wa.me/${STORE_WHATSAPP_NUMBER}?text=${encodeURIComponent(
        `I want to order ${name}`
      )}`;
      const productPageUrl = `${CANONICAL_STORE_ORIGIN}/product/${encodeURIComponent(slug)}`;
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
        let tgResponse: globalThis.Response;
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
          res.status(502).json({ error: safeDesc });
          return;
        }

        res.json({
          ok: true,
          messageId: tgData.result?.message_id ?? null,
        });
      } catch (err) {
        const isTimeout = err instanceof Error && err.name === 'AbortError';
        res.status(502).json({
          error: isTimeout
            ? 'Telegram request timed out. Please try again.'
            : 'Could not reach Telegram right now.',
        });
      } finally {
        clearTimeout(timeout);
      }
    }
  );

  app.use(express.json({ limit: '64kb' }));

  app.post('/api/chat', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error:
          'Assistant service is not configured yet. Please check Settings > Secrets or tap Chat on WhatsApp.',
      });
      return;
    }

    const body = req.body as {
      message?: unknown;
      history?: unknown;
      catalog?: unknown;
    };

    const userMessage =
      typeof body?.message === 'string' ? body.message.trim().slice(0, 600) : '';
    if (!userMessage) {
      res.status(400).json({ error: 'Please enter a message.' });
      return;
    }

    const history = Array.isArray(body?.history)
      ? (body.history as ChatHistoryItem[])
          .slice(-8)
          .filter(
            (m) =>
              (m?.role === 'user' || m?.role === 'assistant') &&
              typeof m?.text === 'string' &&
              m.text.trim().length > 0
          )
      : [];

    const catalog = Array.isArray(body?.catalog)
      ? (body.catalog as CatalogSummaryItem[])
          .slice(0, 30)
          .map(
            (item) =>
              `- ${String(item.name ?? '')} (${String(item.category ?? '')}): ₦${Number(
                item.priceNgn ?? 0
              ).toLocaleString('en-NG')} — ${item.inStock ? 'In Stock' : 'Out of Stock'}`
          )
          .join('\n')
      : '';

    const systemInstruction = `You are Git, the friendly, concise shopping assistant for Git Varieties and Essentials Store ("Shop Smart, Live Better"), delivering nationwide across Nigeria from Lagos.
Help customers quickly and warmly with:
1. Product prices & 6 store categories (Household Essentials; Fashion - Bags, Clothes, Shoes and More [handbags, sneakers, heels, clothes, T-shirts, gowns — NO Ankara]; Food Items; Grocery; Toiletries; And Much More). Current catalog:
${catalog || '- Insulated Stainless Flask & Plush Towel Home Set (Household Essentials): ₦18,500\n- Structured Leather Handbag, Sneakers & Gold Heels Collection (Fashion - Bags, Clothes, Shoes and More): ₦38,500\n- Premium Cotton T-Shirts, Denim Jeans & Casual Blazer (Fashion - Bags, Clothes, Shoes and More): ₦26,000\n- Plum & Champagne Chiffon Evening Gown with Heels (Fashion - Bags, Clothes, Shoes and More): ₦54,000\n- Regal Embroidered Boubou Gown & Senator Collection (Fashion - Bags, Clothes, Shoes and More): ₦55,000\n- Royal Velvet Handbag Clutch, Shoes & Accessories Set (Fashion - Bags, Clothes, Shoes and More): ₦24,500\n- Premium Parboiled Rice & Pure Groundnut Oil Combo (Food Items): ₦34,000\n- Everyday Family Grocery & Pantry Provisions Pack (Grocery): ₦21,500\n- Fresh Care Body Wash, Lotion & Bath Soap Bundle (Toiletries): ₦14,800\n- Deluxe Purple Ribbon Gift Hamper & Variety Box (And Much More): ₦32,000'}
2. Nationwide Delivery Options & Fees:
- Lagos - Abule Taylor / Abule Egba: ₦1,500
- Lagos - Mainland (Ikeja / Surulere / Yaba): ₦3,000
- Lagos - Island (Lekki / Victoria Island / Ikoyi): ₦4,500
- Ogun State: ₦4,000
- Oyo / Osun / Ondo / Ekiti: ₦5,000
- Abuja / Port Harcourt / Other States: ₦6,000
- Pickup at Shop (8, Abiodun Aina, Abule Taylor): FREE
3. Shop Address & Phone Numbers:
- Shop Address: 8, Abiodun Aina, Abule Taylor, Lagos State, Nigeria
- Call No: 09164030736, 09075552097
- WhatsApp: 09164030736 (https://wa.me/2349164030736)
- Facebook: Elizabeth Iyantan Matthew
- TikTok: @hightee841, @mumcytee1
4. Bank Transfer Payment Details:
- Acct No: 5000723301
- Acct Name: Git Varieties and Essentials Store
- Bank: Moniepoint
- Payment is completed right inside Checkout & Payment: transfer the exact total, upload your payment receipt (image or PDF), tick "I have sent the money", and click "Place Order".
5. Order Tracking:
- Signed-in customers can view live order status ("Pending Verification", "Confirmed - Preparing for Delivery", or "Payment Not Confirmed") in the "Me" tab under "My Orders". Customers can also share their Order Reference (GV-...) via WhatsApp on 09164030736.
6. How to Order:
- Tap "Add to Cart" on any product, open your Cart, tap "Proceed to Payment", enter your Full Name, Phone Number, Delivery Location, State, Delivery Address, transfer to Moniepoint account 5000723301, upload your payment receipt, tick "I have sent the money", and tap "Place Order".

Keep responses concise (2–4 short sentences or neat bullet points), warm, and accurate. Never invent products or prices not listed above.`;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const conversationText = history
        .map((h) => `${h.role === 'user' ? 'Customer' : 'Git'}: ${h.text.slice(0, 500)}`)
        .join('\n');

      const prompt = conversationText
        ? `${conversationText}\nCustomer: ${userMessage}\nGit:`
        : userMessage;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(502).json({
          error:
            'Git could not generate a response right now. Please try again or tap Chat on WhatsApp.',
        });
        return;
      }

      res.json({ reply });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to reach Git assistant.';
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Git Varieties and Essentials Store running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
