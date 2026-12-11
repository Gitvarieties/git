import { type Product } from '../types';
import { supabase, SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase';

export interface TelegramPostResult {
  posted: boolean;
  message?: string;
}

const EDGE_FUNCTION_URL = `${SUPABASE_URL.replace(/\/+$/, '')}/functions/v1/telegram-post-product`;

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
    // Convert same-origin local/preview preset asset to a JPEG Data URL for the Edge Function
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
  | { kind: 'unavailable'; status: number; message?: string }
  | { kind: 'error'; message: string };

async function callTelegramEndpoint(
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

    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');

    if (
      response.status === 404 ||
      response.status === 405 ||
      !isJson
    ) {
      return { kind: 'unavailable', status: response.status };
    }

    const data = (await response.json()) as {
      ok?: boolean;
      error?: string;
      message?: string;
    };

    if (response.ok && data?.ok) {
      return { kind: 'ok' };
    }

    const errMsg = data?.error || data?.message || 'Could not post to Telegram channel.';
    if (response.status === 503) {
      return { kind: 'unavailable', status: 503, message: errMsg };
    }

    return { kind: 'error', message: errMsg };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { kind: 'error', message: 'Telegram request timed out.' };
    }
    return { kind: 'unavailable', status: 0 };
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function postNewProductToTelegram(
  product: Pick<Product, 'id' | 'name' | 'priceNgn' | 'description' | 'imageUrl'>
): Promise<TelegramPostResult> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token?.trim();
    if (!accessToken) {
      return {
        posted: false,
        message: 'Please sign in with your admin email to auto-post to Telegram.',
      };
    }

    const basePayload = {
      id: product.id,
      name: product.name,
      priceNgn: product.priceNgn,
      description: product.description,
      imageUrl: product.imageUrl,
    };

    const callLocalBackend = () =>
      callTelegramEndpoint(
        '/api/telegram/post-product',
        {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        basePayload
      );

    const callEdgeFunction = async () => {
      const normalizedImage = await normalizeImageForRemoteEndpoint(product.imageUrl);
      return callTelegramEndpoint(
        EDGE_FUNCTION_URL,
        {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${accessToken}`,
        },
        { ...basePayload, imageUrl: normalizedImage }
      );
    };

    const host =
      typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
    const isStaticCustomDomain =
      host === 'gitvarieties.com' || host === 'www.gitvarieties.com';

    const first = isStaticCustomDomain
      ? await callEdgeFunction()
      : await callLocalBackend();
    if (first.kind === 'ok') return { posted: true };
    if (first.kind === 'error') return { posted: false, message: first.message };

    const second = isStaticCustomDomain
      ? await callLocalBackend()
      : await callEdgeFunction();
    if (second.kind === 'ok') return { posted: true };
    if (second.kind === 'error') return { posted: false, message: second.message };

    if (first.message) {
      return { posted: false, message: first.message };
    }
    if (second.message) {
      return { posted: false, message: second.message };
    }

    return {
      posted: false,
      message: isStaticCustomDomain
        ? 'Deploy the Supabase Edge Function "telegram-post-product" with TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL_ID in Supabase Secrets.'
        : 'Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL_ID in Settings -> Secrets (or Supabase Edge Functions Secrets).',
    };
  } catch {
    return {
      posted: false,
      message: 'Could not reach the Telegram auto-post service.',
    };
  }
}
