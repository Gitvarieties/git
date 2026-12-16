const ADMIN_EMAIL = 'gitvarieties@gmail.com';
const PRIMARY_FROM = 'Git Varieties <orders@gitvarieties.com>';
const FALLBACK_FROM = 'Git Varieties <onboarding@resend.dev>';
const STORE_URL = 'https://gitvarieties.com';
const WHATSAPP_URL = 'https://wa.me/2349164030736';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-requested-with',
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNaira(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `₦${new Intl.NumberFormat('en-NG').format(safe)}`;
}

interface OrderItem {
  name: string;
  price: number;
  quantity: number;
  size: string | null;
  color: string | null;
}

function parseItems(raw: unknown): OrderItem[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }

  return list
    .filter((it): it is Record<string, unknown> => Boolean(it) && typeof it === 'object')
    .slice(0, 50)
    .map((it) => ({
      name: String(it.name ?? 'Item').trim().slice(0, 120) || 'Item',
      price: Math.max(0, Math.round(Number(it.price ?? it.price_ngn ?? 0))),
      quantity: Math.max(1, Math.round(Number(it.quantity ?? 1))),
      size: it.size != null && String(it.size).trim() ? String(it.size).trim() : null,
      color: it.color != null && String(it.color).trim() ? String(it.color).trim() : null,
    }));
}

function buildItemsRowsHtml(items: OrderItem[]): string {
  if (items.length === 0) {
    return '<tr><td colspan="3" style="padding:8px;color:#57486B;">Order items</td></tr>';
  }
  return items
    .map((item) => {
      const variants = [
        item.size ? `Size: ${escapeHtml(item.size)}` : null,
        item.color ? `Color: ${escapeHtml(item.color)}` : null,
      ]
        .filter(Boolean)
        .join(' · ');

      return `
        <tr>
          <td style="padding:8px 6px;border-bottom:1px solid #E8DFF0;color:#1E122B;">
            ${escapeHtml(item.name)}
            ${variants ? `<div style="font-size:11px;color:#6B5B7E;">${variants}</div>` : ''}
          </td>
          <td style="padding:8px 6px;border-bottom:1px solid #E8DFF0;text-align:center;color:#1E122B;">
            ${item.quantity}
          </td>
          <td style="padding:8px 6px;border-bottom:1px solid #E8DFF0;text-align:right;font-weight:600;color:#1E122B;">
            ${escapeHtml(formatNaira(item.price * item.quantity))}
          </td>
        </tr>
      `;
    })
    .join('');
}

interface ResendSendResult {
  ok: boolean;
  status: number;
  id?: string;
  fromUsed: string;
  error?: string;
}

async function sendResendEmail(params: {
  apiKey: string;
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
  label: string;
}): Promise<ResendSendResult> {
  const sendWithSender = async (fromAddress: string) => {
    const body: Record<string, unknown> = {
      from: fromAddress,
      to: [params.to],
      subject: params.subject,
      html: params.html,
    };
    if (params.replyTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.replyTo)) {
      body.reply_to = params.replyTo;
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const text = await res.text().catch(() => '');
    let json: { id?: string; message?: string; name?: string } | null = null;
    try {
      json = text ? (JSON.parse(text) as typeof json) : null;
    } catch {
      json = null;
    }

    return {
      ok: res.ok,
      status: res.status,
      id: json?.id,
      error: json?.message || text.slice(0, 300) || `HTTP ${res.status}`,
    };
  };

  try {
    const first = await sendWithSender(PRIMARY_FROM);
    if (first.ok) {
      console.log(`[send-order-email] ${params.label} sent via ${PRIMARY_FROM}:`, {
        to: params.to,
        id: first.id,
      });
      return { ok: true, status: first.status, id: first.id, fromUsed: PRIMARY_FROM };
    }

    const isUnverifiedDomain =
      first.status === 403 ||
      first.status === 422 ||
      /domain|verify|verified|not allowed/i.test(first.error);

    if (isUnverifiedDomain) {
      console.warn(
        `[send-order-email] ${PRIMARY_FROM} rejected (${first.error}); retrying with ${FALLBACK_FROM}`
      );
      const fallback = await sendWithSender(FALLBACK_FROM);
      if (fallback.ok) {
        console.log(`[send-order-email] ${params.label} sent via ${FALLBACK_FROM}:`, {
          to: params.to,
          id: fallback.id,
        });
        return {
          ok: true,
          status: fallback.status,
          id: fallback.id,
          fromUsed: FALLBACK_FROM,
        };
      }
      console.error(`[send-order-email] ${params.label} fallback failed:`, {
        to: params.to,
        status: fallback.status,
        error: fallback.error,
      });
      return {
        ok: false,
        status: fallback.status,
        fromUsed: FALLBACK_FROM,
        error: fallback.error,
      };
    }

    console.error(`[send-order-email] ${params.label} failed:`, {
      to: params.to,
      status: first.status,
      error: first.error,
    });
    return {
      ok: false,
      status: first.status,
      fromUsed: PRIMARY_FROM,
      error: first.error,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[send-order-email] ${params.label} network error:`, msg);
    return { ok: false, status: 0, fromUsed: PRIMARY_FROM, error: msg };
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ success: false, error: 'Method not allowed' }, 405);
  }

  const resendApiKey = (Deno.env.get('RESEND_API_KEY') ?? '').trim();
  if (!resendApiKey) {
    console.error('[send-order-email] RESEND_API_KEY secret is missing');
    return jsonResponse(
      { success: false, error: 'RESEND_API_KEY secret is not configured' },
      500
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ success: false, error: 'Invalid JSON body' }, 400);
  }

  const record =
    body && typeof body.record === 'object' && body.record !== null
      ? (body.record as Record<string, unknown>)
      : null;

  if (!record) {
    console.error('[send-order-email] Missing record object in payload');
    return jsonResponse(
      { success: false, error: 'Expected POST body { record: order row }' },
      400
    );
  }

  const orderId = String(record.id ?? '').trim();
  const orderNumber = String(
    record.order_number ??
      (orderId
        ? `GV-${orderId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`
        : 'NEW')
  ).trim();
  const customerName = String(record.customer_name ?? 'Valued Customer').trim();
  const customerEmail = String(record.customer_email ?? '').trim();
  const customerPhone = String(record.customer_phone ?? record.phone ?? 'Not provided').trim();
  const paymentMethod = String(record.payment_method ?? 'Bank Transfer').trim();
  const orderStatus = String(record.status ?? 'Awaiting Verification').trim();
  const address = String(record.customer_address ?? record.address ?? '').trim();
  const city = String(record.city ?? record.state ?? '').trim();
  const items = parseItems(record.items);

  const rawTotal = Number(record.total ?? record.total_ngn ?? 0);
  const totalAmount =
    Number.isFinite(rawTotal) && rawTotal > 0
      ? rawTotal
      : items.reduce((sum, it) => sum + it.price * it.quantity, 0);
  const formattedTotal = formatNaira(totalAmount);

  const itemsRowsHtml = buildItemsRowsHtml(items);
  const deliveryText = [address, city].filter(Boolean).join(', ');

  // 1) Email to Admin (gitvarieties@gmail.com)
  const adminHtml = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #E8DFF0;border-radius:12px;color:#1E122B;background:#ffffff;">
      <h2 style="color:#5B21B6;margin:0 0 8px;">New Order #${escapeHtml(orderNumber)}</h2>
      <p style="margin:0 0 16px;color:#57486B;font-size:14px;">
        Status: <strong>${escapeHtml(orderStatus)}</strong> · Payment: <strong>${escapeHtml(paymentMethod)}</strong>
      </p>
      <div style="background:#FAF8FB;border:1px solid #E8DFF0;border-radius:8px;padding:14px;margin-bottom:16px;font-size:14px;">
        <p style="margin:4px 0;"><strong>Customer Name:</strong> ${escapeHtml(customerName)}</p>
        <p style="margin:4px 0;"><strong>Customer Phone:</strong> ${escapeHtml(customerPhone)}</p>
        <p style="margin:4px 0;"><strong>Customer Email:</strong> ${escapeHtml(customerEmail || 'Not provided')}</p>
        ${deliveryText ? `<p style="margin:4px 0;"><strong>Delivery Address:</strong> ${escapeHtml(deliveryText)}</p>` : ''}
        ${orderId ? `<p style="margin:4px 0;"><strong>Order ID:</strong> ${escapeHtml(orderId)}</p>` : ''}
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
        <thead>
          <tr style="background:#F4EFF8;text-align:left;">
            <th style="padding:8px 6px;">Item</th>
            <th style="padding:8px 6px;text-align:center;">Qty</th>
            <th style="padding:8px 6px;text-align:right;">Amount</th>
          </tr>
        </thead>
        <tbody>${itemsRowsHtml}</tbody>
      </table>
      <p style="font-size:16px;font-weight:700;color:#5B21B6;margin:0;">
        Total: ${escapeHtml(formattedTotal)}
      </p>
    </div>
  `;

  const adminResult = await sendResendEmail({
    apiKey: resendApiKey,
    to: ADMIN_EMAIL,
    subject: `New Order #${orderNumber} — ${formattedTotal} (${customerName})`,
    html: adminHtml,
    replyTo: customerEmail || undefined,
    label: 'Admin',
  });

  // 2) Email to Customer (record.customer_email)
  let customerResult: ResendSendResult;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    console.error('[send-order-email] Invalid or missing customer_email:', {
      orderId,
      customerEmail,
    });
    customerResult = {
      ok: false,
      status: 422,
      fromUsed: PRIMARY_FROM,
      error: 'Missing or invalid customer_email on order record',
    };
  } else {
    const customerHtml = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #E8DFF0;border-radius:12px;color:#1E122B;background:#ffffff;">
        <h2 style="color:#5B21B6;margin:0 0 10px;">Thank You for Your Order!</h2>
        <p style="font-size:15px;">Hello <strong>${escapeHtml(customerName)}</strong>,</p>
        <p style="font-size:14px;color:#4A3B5C;">
          We have received your order <strong>#${escapeHtml(orderNumber)}</strong> at Git Varieties and Essentials Store.
        </p>

        <div style="background:#FFFBEB;border:1px solid #F3DC96;border-radius:10px;padding:16px;margin:16px 0;">
          <p style="margin:0 0 6px;font-size:14px;"><strong>Payment Method:</strong> ${escapeHtml(paymentMethod)}</p>
          <p style="margin:4px 0;font-size:14px;"><strong>Bank:</strong> Moniepoint</p>
          <p style="margin:4px 0;font-size:14px;"><strong>Account Number:</strong> <span style="color:#5B21B6;font-weight:700;">5000723301</span></p>
          <p style="margin:4px 0;font-size:14px;"><strong>Account Name:</strong> Git Varieties and Essentials Store</p>
          <p style="margin:8px 0 0;font-size:14px;color:#5B21B6;font-weight:700;">
            Order Total: ${escapeHtml(formattedTotal)}
          </p>
        </div>

        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:14px;">
          <thead>
            <tr style="background:#F4EFF8;text-align:left;">
              <th style="padding:8px 6px;">Item</th>
              <th style="padding:8px 6px;text-align:center;">Qty</th>
              <th style="padding:8px 6px;text-align:right;">Subtotal</th>
            </tr>
          </thead>
          <tbody>${itemsRowsHtml}</tbody>
        </table>

        <p style="font-size:15px;font-weight:700;color:#1E122B;margin:0 0 16px;">
          Total: <span style="color:#5B21B6;">${escapeHtml(formattedTotal)}</span>
        </p>

        <p style="font-size:13px;color:#57486B;margin:0;">
          Track your order in <a href="${STORE_URL}/me" style="color:#5B21B6;font-weight:600;">My Orders</a>
          or contact us on <a href="${WHATSAPP_URL}" style="color:#15803D;font-weight:600;">WhatsApp (09164030736)</a>.
        </p>
      </div>
    `;

    customerResult = await sendResendEmail({
      apiKey: resendApiKey,
      to: customerEmail,
      subject: `Order Confirmation #${orderNumber} — Git Varieties`,
      html: customerHtml,
      replyTo: ADMIN_EMAIL,
      label: 'Customer',
    });
  }

  const success = adminResult.ok || customerResult.ok;
  if (!adminResult.ok || !customerResult.ok) {
    console.error('[send-order-email] Partial or failed email delivery:', {
      orderId,
      orderNumber,
      adminResult,
      customerResult,
    });
  }

  return jsonResponse(
    {
      success,
      order_id: orderId || null,
      order_number: orderNumber,
      admin_email: adminResult,
      customer_email: customerResult,
    },
    success ? 200 : 502
  );
});
