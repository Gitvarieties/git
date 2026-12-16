import { formatNaira } from '../data/initialProducts';
import { normalizeOrderPipelineStage, type Order } from '../types';
import { supabase, SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase';

const SEEN_ORDERS_KEY = 'git_varieties_seen_order_ids';
const SENT_EMAIL_LOG_KEY = 'git_varieties_sent_order_emails';
export const NEW_ORDER_EVENT_NAME = 'git-varieties-new-order';
export const SEEN_ORDERS_UPDATED_EVENT = 'git-varieties-seen-orders-updated';

export function getSeenOrderIds(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_ORDERS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.map((id) => String(id)))
      : new Set();
  } catch {
    return new Set();
  }
}

export function markOrderIdSeenLocal(orderId: string): Set<string> {
  const next = getSeenOrderIds();
  if (orderId) {
    next.add(orderId);
  }
  try {
    localStorage.setItem(
      SEEN_ORDERS_KEY,
      JSON.stringify(Array.from(next).slice(-300))
    );
    window.dispatchEvent(new CustomEvent(SEEN_ORDERS_UPDATED_EVENT));
  } catch {
    // Ignore storage issues
  }
  return next;
}

export function markOrderIdsSeenLocal(orderIds: string[]): Set<string> {
  const next = getSeenOrderIds();
  orderIds.forEach((id) => {
    if (id) next.add(id);
  });
  try {
    localStorage.setItem(
      SEEN_ORDERS_KEY,
      JSON.stringify(Array.from(next).slice(-300))
    );
    window.dispatchEvent(new CustomEvent(SEEN_ORDERS_UPDATED_EVENT));
  } catch {
    // Ignore storage issues
  }
  return next;
}

export function isOrderNewForAdmin(
  order: Order,
  seenIds?: Set<string>
): boolean {
  if (order.adminSeen === true) return false;
  if (seenIds && seenIds.has(order.id)) return false;
  if (order.adminSeen === false) return true;
  return normalizeOrderPipelineStage(order.status) === 'Awaiting Verification';
}

export function playOrderAlertSound(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Autoplay restriction before user interaction
      });
    }

    const now = ctx.currentTime;
    const notes = [880, 1174.66, 1318.51];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.13);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.13);
      gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.13 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.13 + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.13);
      osc.stop(now + idx * 0.13 + 0.26);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {
        // Ignore close errors
      });
    }, 1000);
  } catch {
    // Ignore Web Audio unsupported errors
  }
}

export function broadcastNewOrderEvent(order: Order): void {
  try {
    window.dispatchEvent(
      new CustomEvent<Order>(NEW_ORDER_EVENT_NAME, { detail: order })
    );
  } catch {
    // Ignore event dispatch errors
  }
}

export async function requestBrowserOrderNotificationsPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  try {
    if (Notification.permission === 'granted') return 'granted';
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function triggerBrowserOrderNotification(
  order: Order,
  onClickOrder?: () => void
): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    const itemSummary = order.items
      .slice(0, 2)
      .map((i) => `${i.name} (x${i.quantity})`)
      .join(', ');
    const moreCount =
      order.items.length > 2 ? ` +${order.items.length - 2} more` : '';
    const n = new Notification(
      `New Order ${order.orderNumber} — ${formatNaira(order.totalNgn)}`,
      {
        body: `${order.customerName} (${order.customerPhone}) ordered ${itemSummary}${moreCount}`,
        icon: '/assets/aistudio/IMG-20261203-WA8329_8f721739.jpg',
        tag: `order-${order.id}`,
      }
    );
    if (onClickOrder) {
      n.onclick = () => {
        window.focus();
        onClickOrder();
        n.close();
      };
    }
  } catch {
    // Ignore notification restrictions
  }
}

function wasOrderEmailAlreadyDispatched(orderId: string): boolean {
  try {
    const raw = localStorage.getItem(SENT_EMAIL_LOG_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw);
    return Array.isArray(list) && list.includes(orderId);
  } catch {
    return false;
  }
}

function markOrderEmailDispatched(orderId: string): void {
  try {
    const raw = localStorage.getItem(SENT_EMAIL_LOG_KEY);
    const list: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    if (!list.includes(orderId)) {
      localStorage.setItem(
        SENT_EMAIL_LOG_KEY,
        JSON.stringify([...list, orderId].slice(-100))
      );
    }
  } catch {
    // Ignore storage issues
  }
}

export async function sendOrderConfirmationEmails(
  order: Order
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  if (wasOrderEmailAlreadyDispatched(order.id)) {
    console.log('send-order-email already dispatched for order:', order.id);
    return { ok: true };
  }

  const customerEmail = String(order.customerEmail ?? '').trim();
  const cleanItems = (Array.isArray(order.items) ? order.items : []).map(
    (item) => ({
      name: String(item.name ?? 'Item').trim() || 'Item',
      price: Math.max(1, Math.round(Number(item.price ?? item.priceNgn ?? 0))),
      quantity: Math.max(1, Math.round(Number(item.quantity ?? 1))),
      size: item.size != null && String(item.size).trim() ? String(item.size).trim() : null,
      color: item.color != null && String(item.color).trim() ? String(item.color).trim() : null,
    })
  );

  const body = {
    order_id: String(order.id ?? ''),
    order_number: String(order.orderNumber ?? ''),
    customer_email: customerEmail,
    customer_name: String(order.customerName ?? ''),
    customer_phone: String(order.customerPhone ?? ''),
    total: Number.isFinite(order.totalNgn)
      ? Math.max(0, Math.round(order.totalNgn))
      : 0,
    items: cleanItems,
    payment_method: 'Bank Transfer',
    status: String(order.status ?? 'Awaiting Verification'),
    address: String(order.deliveryAddress ?? ''),
    city: String(order.city || order.state || ''),
    source: 'frontend',
  };

  const endpoint = `${SUPABASE_URL.replace(
    /\/+$/,
    ''
  )}/functions/v1/send-order-email`;

  console.log('Calling send-order-email with', body);

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token =
      sessionData.session?.access_token?.trim() || SUPABASE_ANON_KEY;

    // Direct fetch omits X-Client-Info so preflight matches Edge Function Access-Control-Allow-Headers: authorization, apikey, content-type
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

    const rawText = await res.text().catch(() => '');
    let data: unknown = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {
      data = rawText || null;
    }

    const payloadError =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error?: unknown }).error ?? '')
        : '';
    const error =
      !res.ok || (data && typeof data === 'object' && (data as { ok?: unknown }).ok === false)
        ? payloadError || `send-order-email returned HTTP ${res.status}`
        : null;

    console.log('send-order-email result', {
      status: res.status,
      ok: res.ok,
      data,
      error,
    });

    if (error) {
      console.error('send-order-email failed:', { status: res.status, data, error });
      return { ok: false, data, error };
    }

    markOrderEmailDispatched(order.id);
    return { ok: true, data };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Unable to reach send-order-email.';
    console.error('send-order-email result', { data: null, error: msg, rawError: err });
    return { ok: false, error: msg };
  }
}

export async function sendOrderStatusEmailNotification(
  orderId: string,
  newStatus: string
): Promise<{ ok: boolean; message?: string }> {
  const endpoint = `${SUPABASE_URL.replace(
    /\/+$/,
    ''
  )}/functions/v1/send-order-status-email`;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token =
      sessionData.session?.access_token?.trim() || SUPABASE_ANON_KEY;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          order_id: orderId,
          new_status: newStatus,
        }),
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        message?: string;
      } | null;
      if (res.ok && json?.ok !== false) {
        return { ok: true, message: json?.message };
      }
      return {
        ok: false,
        message:
          json?.error ||
          json?.message ||
          `Email function returned status ${res.status}`,
      };
    } finally {
      window.clearTimeout(timeout);
    }
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : 'Unable to reach email service.',
    };
  }
}
