import { formatNaira } from '../data/initialProducts';
import { normalizeOrderPipelineStage, type Order } from '../types';

const SEEN_ORDERS_KEY = 'git_varieties_seen_order_ids';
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
