import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import {
  decodeBase64DataImage,
  formatProductOgTags,
  injectProductOgIntoHtml,
  normalizeSupabaseProductRow,
  slugifyProductName,
} from './src/lib/ogHtml';

const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL?.trim() ||
  'https://bwdmevecmimormzumqfo.supabase.co';
const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
  'sb_publishable_r156Ucr_KMnxbT9Ny1Trzg_Tzrr2UyZ';

const rootDir = import.meta.dirname;
const CANONICAL_STORE_ORIGIN = 'https://gitvarieties.com';

async function generateStaticProductOgPages(distDir: string): Promise<void> {
  const indexHtmlPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) return;
  const baseHtml = fs.readFileSync(indexHtmlPath, 'utf-8');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/products?select=id,name,price,description,image_url,images,is_active&limit=300`,
      {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
        signal: controller.signal,
      }
    );
    if (!res.ok) return;
    const rows = (await res.json()) as unknown;
    if (!Array.isArray(rows) || rows.length === 0) return;

    const ogImgDir = path.join(distDir, 'og-products');
    fs.mkdirSync(ogImgDir, { recursive: true });

    for (const rawRow of rows) {
      if (!rawRow || typeof rawRow !== 'object') continue;
      const product = normalizeSupabaseProductRow(rawRow as Record<string, unknown>);
      if (!product) continue;

      const slug = slugifyProductName(product.name, product.id);
      if (!slug) continue;

      let ogImageUrl = `${CANONICAL_STORE_ORIGIN}/og-image.jpg`;
      const rawImg = product.imageUrl.trim();
      const decoded = rawImg ? decodeBase64DataImage(rawImg) : null;

      if (decoded) {
        const imgFilename = `${slug}.${decoded.ext}`;
        fs.writeFileSync(path.join(ogImgDir, imgFilename), decoded.buffer);
        ogImageUrl = `${CANONICAL_STORE_ORIGIN}/og-products/${encodeURIComponent(
          imgFilename
        )}`;
      } else if (rawImg.startsWith('https://')) {
        ogImageUrl = rawImg;
      } else if (rawImg.startsWith('/')) {
        ogImageUrl = `${CANONICAL_STORE_ORIGIN}${rawImg}`;
      }

      const ogMeta = formatProductOgTags(product, {
        shareOrigin: CANONICAL_STORE_ORIGIN,
        ogImageUrl,
      });
      const productHtml = injectProductOgIntoHtml(baseHtml, ogMeta);

      const slugsToWrite = new Set<string>([slug]);
      const idSlug = product.id.trim();
      if (idSlug && /^[A-Za-z0-9_-]+$/.test(idSlug)) {
        slugsToWrite.add(idSlug);
      }

      for (const s of slugsToWrite) {
        const targetDir = path.join(distDir, 'product', s);
        fs.mkdirSync(targetDir, { recursive: true });
        fs.writeFileSync(path.join(targetDir, 'index.html'), productHtml, 'utf-8');
      }
    }
  } catch {
    // Offline or timeout: keep build resilient using default index.html & 404.html
  } finally {
    clearTimeout(timeout);
  }
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/, generates 404.html for GitHub Pages SPA routing,
      // and pre-renders static OpenGraph product pages for iPhone/WhatsApp crawlers.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        async closeBundle(error?: Error): Promise<void> {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
          const indexHtml = path.join(distDir, 'index.html');
          const fallback404 = path.join(distDir, '404.html');
          if (fs.existsSync(indexHtml)) {
            fs.copyFileSync(indexHtml, fallback404);
            const trackDir = path.join(distDir, 'track-order');
            fs.mkdirSync(trackDir, { recursive: true });
            fs.copyFileSync(indexHtml, path.join(trackDir, 'index.html'));
          }
          await generateStaticProductOgPages(distDir);
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
