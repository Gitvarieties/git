import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const CANONICAL_STORE_ORIGIN = 'https://gitvarieties.com';
const DEFAULT_OG_IMAGE = `${CANONICAL_STORE_ORIGIN}/og-image.jpg`;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function slugify(name: string, id = ''): string {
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

function decodeBase64Image(
  rawUrl: string
): { mime: string; bytes: Uint8Array } | null {
  const match = rawUrl
    .trim()
    .match(/^data:image\/(jpeg|jpg|png|webp|gif);base64,([A-Za-z0-9+/=\r\n]+)$/i);
  if (!match) return null;
  const rawExt = match[1].toLowerCase();
  const mime = rawExt === 'jpg' ? 'image/jpeg' : `image/${rawExt}`;
  const binary = atob(match[2].replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.length > 0 ? { mime, bytes } : null;
}

Deno.serve(async (req: Request): Promise<Response> => {
  const reqUrl = new URL(req.url);
  const pathAfter = reqUrl.pathname.replace(/^.*\/product-preview\/?/, '');
  const rawSlug = decodeURIComponent(
    (reqUrl.searchParams.get('slug') || pathAfter || '').trim()
  )
    .toLowerCase()
    .replace(/\.(jpe?g|png|webp)$/i, '')
    .replace(/^\/+|\/+$/g, '');

  const wantImage = reqUrl.searchParams.get('img') === '1';

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').trim();
  const supabaseAnonKey = (Deno.env.get('SUPABASE_ANON_KEY') ?? '').trim();

  let title = 'Git Varieties - Quality Bags, Shoes & More';
  let description =
    'Shop quality bags, shoes and more. Fast delivery in Kaduna & Nigeria.';
  let imageUrl = DEFAULT_OG_IMAGE;
  let shareUrl = `${CANONICAL_STORE_ORIGIN}/`;

  if (supabaseUrl && supabaseAnonKey && rawSlug) {
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await supabase
      .from('products')
      .select('id, name, price, description, image_url, images')
      .limit(300);

    const rows = Array.isArray(data) ? data : [];
    const matched = rows.find((row) => {
      const r = row as Record<string, unknown>;
      const id = String(r.id ?? '').trim().toLowerCase();
      const name = String(r.name ?? '').trim();
      return (
        id === rawSlug ||
        slugify(name, id) === rawSlug ||
        altSlugify(name) === rawSlug
      );
    }) as Record<string, unknown> | undefined;

    if (matched) {
      const name = String(matched.name ?? '').trim();
      const id = String(matched.id ?? '').trim();
      const slug = slugify(name, id);
      const price = Math.round(Number(matched.price ?? 0));
      const formattedPrice = new Intl.NumberFormat('en-NG').format(price);
      const cleanDesc = String(matched.description ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 150);

      let rawImg = String(matched.image_url ?? '').trim();
      if (!rawImg && Array.isArray(matched.images)) {
        rawImg =
          matched.images
            .map((v) => String(v ?? '').trim())
            .find((u) => u && !u.startsWith('__video__:')) || '';
      }

      if (wantImage) {
        const decoded = decodeBase64Image(rawImg);
        if (decoded) {
          return new Response(decoded.bytes.buffer as ArrayBuffer, {
            status: 200,
            headers: {
              'Content-Type': decoded.mime,
              'Cache-Control': 'public, max-age=3600',
            },
          });
        }
        if (rawImg.startsWith('https://')) {
          return Response.redirect(rawImg, 302);
        }
        return Response.redirect(DEFAULT_OG_IMAGE, 302);
      }

      title = `${name} - ₦${formattedPrice} | Git Varieties`;
      description = cleanDesc
        ? `${cleanDesc} - Order now on WhatsApp`
        : `Order ${name} - ₦${formattedPrice} now on WhatsApp`;
      shareUrl = `${CANONICAL_STORE_ORIGIN}/product/${encodeURIComponent(
        slug
      )}?buy_now=true`;

      if (rawImg.startsWith('https://')) {
        imageUrl = rawImg;
      } else if (rawImg.startsWith('data:image/')) {
        imageUrl = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/product-preview?slug=${encodeURIComponent(
          slug
        )}&img=1`;
      } else if (rawImg.startsWith('/')) {
        imageUrl = `${CANONICAL_STORE_ORIGIN}${rawImg}`;
      }
    }
  }

  if (wantImage) {
    return Response.redirect(DEFAULT_OG_IMAGE, 302);
  }

  const eTitle = escapeHtml(title);
  const eDesc = escapeHtml(description);
  const eImg = escapeHtml(imageUrl);
  const eUrl = escapeHtml(shareUrl);

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${eTitle}</title>
    <meta name="description" content="${eDesc}" />
    <meta property="og:type" content="product" />
    <meta property="og:site_name" content="Git Varieties" />
    <meta property="og:title" content="${eTitle}" />
    <meta property="og:description" content="${eDesc}" />
    <meta property="og:image" content="${eImg}" />
    <meta property="og:url" content="${eUrl}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${eTitle}" />
    <meta name="twitter:description" content="${eDesc}" />
    <meta name="twitter:image" content="${eImg}" />
    <meta http-equiv="refresh" content="0;url=${eUrl}" />
  </head>
  <body>
    <p><a href="${eUrl}">${eTitle}</a></p>
  </body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
});
