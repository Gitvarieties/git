import { type Product } from '../types';
import { supabase } from './supabase';

export interface TelegramPostResult {
  posted: boolean;
  message?: string;
}

export async function postNewProductToTelegram(
  product: Pick<Product, 'id' | 'name' | 'priceNgn' | 'description' | 'imageUrl'>
): Promise<TelegramPostResult> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 18000);

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token?.trim();
    if (!accessToken) {
      return {
        posted: false,
        message: 'Please sign in with your admin email to auto-post to Telegram.',
      };
    }
    const response = await fetch('/api/telegram/post-product', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        id: product.id,
        name: product.name,
        priceNgn: product.priceNgn,
        description: product.description,
        imageUrl: product.imageUrl,
      }),
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      return {
        posted: false,
        message:
          'Auto-post requires the server backend with Telegram secrets configured.',
      };
    }

    const data = (await response.json()) as {
      ok?: boolean;
      error?: string;
    };

    if (!response.ok || !data?.ok) {
      return {
        posted: false,
        message: data?.error || 'Could not post to Telegram channel.',
      };
    }

    return { posted: true };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { posted: false, message: 'Telegram request timed out.' };
    }
    return {
      posted: false,
      message: 'Could not reach the Telegram auto-post endpoint.',
    };
  } finally {
    window.clearTimeout(timeout);
  }
}
