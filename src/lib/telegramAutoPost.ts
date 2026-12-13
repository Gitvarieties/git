import { type Product } from '../types';
import { supabase, SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase';

export interface TelegramPostResult {
  posted: boolean;
  message?: string;
}

const EDGE_FUNCTION_URL = `${SUPABASE_URL.replace(/\/+$/, '')}/functions/v1/telegram-post`;

async function normalizeImageForRemoteEndpoint(rawUrl: string): Promise<string> {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed || trimmed.startsWith('data:image/') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  if (typeof window === 'undefined') {
    return trimmed;
  }
  try {
    const resolved = new URL(trimmed, window.location.origin);
    if (resolved.origin !== window.location.origin) {
      return resolved.protocol === 'https:' ? resolved.toString() : trimmed;
    }
    const host = resolved.hostname.toLowerCase();
    if (host === 'gitvarieties.com' || host === 'www.gitvarieties.com') {
      return `https://gitvarieties.com${resolved.pathname}`;
    }
    const res = await fetch(resolved.toString());
    if (!res.ok) return trimmed;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return trimmed;
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? trimmed));
      reader.onerror = () => resolve(trimmed);
      reader.readAsDataURL(blob);
    });
  } catch {
    return trimmed;
  }
}

type EndpointAttempt =
  | { kind: 'ok' }
  | { kind: 'fallback'; message?: string }
  | { kind: 'error'; message: string };

async function postToEndpoint(
  url: string,
  headers: Record<string, string>,
  payload: Record<string, unknown>,
  timeoutMs = 18000
): Promise<EndpointAttempt> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      message?: string;
    } | null;

    if (response.ok && data?.ok) {
      return { kind: 'ok' };
    }

    const errMsg = data?.error || data?.message;
    if (response.status === 404 || response.status === 405 || response.status === 503 || !data) {
      return { kind: 'fallback', message: errMsg };
    }

    return { kind: 'error', message: errMsg || 'Could not post to Telegram channel.' };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { kind: 'error', message: 'Telegram request timed out.' };
    }
    return { kind: 'fallback' };
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function postNewProductToTelegram(
  product: Pick<Product, 'id' | 'name' | 'priceNgn' | 'description' | 'imageUrl'>
): Promise<TelegramPostResult> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    let session = sessionData.session;
    const expiresSoon =
      typeof session?.expires_at === 'number' &&
      session.expires_at * 1000 - Date.now() < 60_000;
    if (session && expiresSoon) {
      const { data: refreshed } = await supabase.auth.refreshSession();
      if (refreshed.session) {
        session = refreshed.session;
      }
    }
    const accessToken = session?.access_token?.trim();
    if (!accessToken) {
      return {
        posted: false,
        message: 'Sign in with your admin email to auto-post to Telegram.',
      };
    }

    const basePayload = {
      id: product.id,
      name: product.name,
      priceNgn: product.priceNgn,
      description: product.description,
      imageUrl: product.imageUrl,
    };

    const callEdgeFunction = async () => {
      const normalizedImage = await normalizeImageForRemoteEndpoint(product.imageUrl);
      return postToEndpoint(
        EDGE_FUNCTION_URL,
        {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${accessToken}`,
        },
        { ...basePayload, imageUrl: normalizedImage }
      );
    };

    const callBuiltInRoute = () =>
      postToEndpoint(
        '/api/telegram/post-product',
        {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        basePayload
      );

    const host =
      typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
    const isGitHubPages =
      host === 'gitvarieties.com' || host === 'www.gitvarieties.com';

    const primary = isGitHubPages
      ? await callEdgeFunction()
      : await callBuiltInRoute();
    if (primary.kind === 'ok') return { posted: true };
    if (primary.kind === 'error') return { posted: false, message: primary.message };

    const secondary = isGitHubPages
      ? await callBuiltInRoute()
      : await callEdgeFunction();
    if (secondary.kind === 'ok') return { posted: true };
    if (secondary.kind === 'error') return { posted: false, message: secondary.message };

    return {
      posted: false,
      message:
        primary.message ||
        secondary.message ||
        'Deploy the Supabase Edge Function "telegram-post" with TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL_ID in Supabase Edge Functions -> Secrets.',
    };
  } catch {
    return {
      posted: false,
      message: 'Could not reach Telegram auto-post.',
    };
  }
}
