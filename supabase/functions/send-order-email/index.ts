import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const STORE_ADMIN_EMAIL = 'gitvarieties@gmail.com';
const DEFAULT_FROM_EMAIL = 'Git Varieties Store <orders@gitvarieties.com>';
const CANONICAL_STORE_ORIGIN = 'https://gitvarieties.com';
const STORE_WHATSAPP_URL = 'https://wa.me/2349164030736';

const DEFAULT_ALLOWED_ORIGINS = new Set<string>([
  'https://gitvarieties.com',
  'https://www.gitvarieties.com',
  'https://ais-dev-xntyoyrgd6c53bhrghymid-388105022223.europe-west2.run.app',
  'https://ais-pre-xntyoyrgd6c53bhrghymid-388105022223.europe-west2.run.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
]);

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

  if (
    origin &&
    (allowed.has(origin) || /^https:\/\/[a-z0-9-]+\.github\.io$/i.test(origin))
  ) {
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

function escapeHtml(value: string): string {
  return value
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

interface OrderEmailItem {
  name: string;
  price: number;
  quantity: number;
  size: string | null;
  color: string | null;
}

function parseItemsList(raw: unknown): OrderEmailItem[] {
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
      price: Math.max(
        0,
        Math.round(Number(it.price ?? it.priceNgn ?? it.price_ngn ?? 0))
      ),
      quantity: Math.max(1, Math.round(Number(it.quantity ?? 1))),
      size: it.size != null && String(it.size).trim() ? String(it.size).trim() : null,
      color:
        it.color != null && String(it.color).trim() ? String(it.color).trim() : null,
    }));
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

interface ResendAttemptResult {
  attempted: boolean;
  ok: boolean;
  status: number;
  id?: string;
  error?: string;
}

async function sendViaResend(params: {
  apiKey: string;
  from: string;
  to: string[];
  subject: string;
  html: string;
  replyTo?: string;
  label: string;
}): Promise<ResendAttemptResult> {
  try {
    const payload: Record<string, unknown> = {
      from: params.from,
      to: params.to,
      subject: params.subject,
      html: params.html,
    };
    if (params.replyTo && isValidEmail(params.replyTo)) {
      payload.reply_to = params.replyTo;
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const rawText = await res.text().catch(() => '');
    let parsed: { id?: string; message?: string; name?: string } | null = null;
    try {
      parsed = rawText ? (JSON.parse(rawText) as typeof parsed) : null;
    } catch {
      parsed = null;
    }

    if (!res.ok) {
      const errMsg = parsed?.message || rawText.slice(0, 300) || `HTTP ${res.status}`;
      console.error(`[send-order-email] ${params.label} Resend error:`, {
        status: res.status,
        error: errMsg,
        to: params.to,
      });
      return {
        attempted: true,
        ok: false,
        status: res.status,
        error: errMsg,
      };
    }

    console.log(`[send-order-email] ${params.label} Resend success:`, {
      status: res.status,
      id: parsed?.id,
      to: params.to,
    });
    return {
      attempted: true,
      ok: true,
      status: res.status,
      id: parsed?.id,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[send-order-email] ${params.label} network exception:`, msg);
    return {
      attempted: false,
      ok: false,
      status: 0,
      error: msg,
    };
  }
}

function buildItemsRowsHtml(items: OrderEmailItem[]): string {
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
            ${
              variants
                ? `<div style="font-size:11px;color:#6B5B7E;">${variants}</div>`
                : ''
            }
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
    return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405, origin);
  }

  const cors = getCorsHeaders(origin);
  if (origin && !cors['Access-Control-Allow-Origin']) {
    return jsonResponse({ ok: false, error: 'Origin not allowed.' }, 403, origin);
  }

  let rawBody: Record<string, unknown>;
  try {
    rawBody = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON payload.' }, 400, origin);
  }

  const recordPayload =
    rawBody.record && typeof rawBody.record === 'object'
      ? (rawBody.record as Record<string, unknown>)
      : {};
  const payload = { ...recordPayload, ...rawBody };

  const orderId = String(payload.order_id ?? payload.id ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  const source = String(payload.source ?? 'frontend').trim();

  let customerEmail = String(
    payload.customer_email ?? payload.customerEmail ?? ''
  ).trim();
  let customerName = String(
    payload.customer_name ?? payload.customerName ?? ''
  ).trim();
  let customerPhone = String(
    payload.customer_phone ?? payload.phone ?? payload.customerPhone ?? ''
  ).trim();
  let paymentMethod = String(
    payload.payment_method ?? payload.paymentMethod ?? 'Bank Transfer'
  ).trim();
  let orderStatus = String(payload.status ?? 'Awaiting Verification').trim();
  let orderNumber = String(
    payload.order_number ?? payload.orderNumber ?? ''
  ).trim();
  let addressText = String(
    payload.address ??
      payload.delivery_address ??
      payload.customer_address ??
      ''
  ).trim();
  let cityText = String(payload.city ?? payload.state ?? '').trim();
  let totalAmount = Number(
    payload.total ?? payload.total_ngn ?? payload.totalNgn ?? 0
  );
  let items = parseItemsList(payload.items);

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').trim();
  const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
  const anonKey = (Deno.env.get('SUPABASE_ANON_KEY') ?? '').trim();
  const authHeader = req.headers.get('authorization');

  const dbKey = serviceRoleKey || anonKey;
  const db =
    supabaseUrl && dbKey
      ? createClient(supabaseUrl, dbKey, {
          auth: { persistSession: false, autoRefreshToken: false },
          global:
            !serviceRoleKey && authHeader
              ? { headers: { Authorization: authHeader } }
              : undefined,
        })
      : null;

  // Fetch order by order_id from orders table if body is missing customer_email (or details)
  if (
    orderId &&
    db &&
    (!isValidEmail(customerEmail) ||
      !customerName ||
      items.length === 0 ||
      !Number.isFinite(totalAmount) ||
      totalAmount <= 0 ||
      source === 'pg_net_trigger')
  ) {
    const { data: dbOrder, error: dbErr } = await db
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .maybeSingle();

    if (dbErr) {
      console.error('[send-order-email] Failed to fetch order from DB:', {
        order_id: orderId,
        error: dbErr.message,
      });
    } else if (dbOrder && typeof dbOrder === 'object') {
      const row = dbOrder as Record<string, unknown>;
      if (
        source === 'pg_net_trigger' &&
        row.confirmation_email_sent_at
      ) {
        console.log(
          '[send-order-email] Skipping duplicate pg_net_trigger call (already sent):',
          { order_id: orderId }
        );
        return jsonResponse(
          {
            ok: true,
            skipped: true,
            reason: 'Confirmation emails already dispatched for this order.',
            order_id: orderId,
          },
          200,
          origin
        );
      }

      if (!isValidEmail(customerEmail)) {
        customerEmail = String(
          row.customer_email ?? row.customerEmail ?? ''
        ).trim();
      }
      if (!customerName) {
        customerName = String(
          row.customer_name ?? row.customerName ?? ''
        ).trim();
      }
      if (!customerPhone) {
        customerPhone = String(
          row.customer_phone ?? row.phone ?? row.customerPhone ?? ''
        ).trim();
      }
      if (!paymentMethod || paymentMethod === 'Bank Transfer') {
        paymentMethod =
          String(row.payment_method ?? row.paymentMethod ?? '').trim() ||
          'Bank Transfer';
      }
      if (!orderStatus || orderStatus === 'Awaiting Verification') {
        orderStatus =
          String(row.status ?? '').trim() || 'Awaiting Verification';
      }
      if (!orderNumber) {
        orderNumber = String(
          row.order_number ?? row.orderNumber ?? ''
        ).trim();
      }
      if (!addressText) {
        addressText = String(
          row.address ?? row.customer_address ?? row.delivery_address ?? ''
        ).trim();
      }
      if (!cityText) {
        cityText = String(row.city ?? row.state ?? '').trim();
      }
      if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
        totalAmount = Number(row.total ?? row.total_ngn ?? row.totalNgn ?? 0);
      }
      if (items.length === 0) {
        items = parseItemsList(row.items);
      }
    }
  }

  if (!orderNumber) {
    orderNumber = orderId
      ? `GV-${orderId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`
      : 'GV-ORDER';
  }
  if (!customerName) customerName = 'Valued Customer';
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    totalAmount = items.reduce((sum, it) => sum + it.price * it.quantity, 0);
  }

  const formattedTotal = formatNaira(totalAmount);
  const resendApiKey = (Deno.env.get('RESEND_API_KEY') ?? '').trim();
  const fromEmail = (
    Deno.env.get('ORDER_FROM_EMAIL') || DEFAULT_FROM_EMAIL
  ).trim();

  if (!resendApiKey) {
    console.error('[send-order-email] RESEND_API_KEY secret is not configured.');
    return jsonResponse(
      {
        ok: false,
        error: 'RESEND_API_KEY is not configured.',
        order_id: orderId || null,
      },
      500,
      origin
    );
  }

  const itemsRowsHtml = buildItemsRowsHtml(items);
  const fullLocation = [addressText, cityText].filter(Boolean).join(', ');

  // Email A: Admin Notification -> gitvarieties@gmail.com
  const adminHtml = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #E8DFF0;border-radius:12px;color:#1E122B;background:#ffffff;">
      <h2 style="color:#5B21B6;margin:0 0 8px;">New Order Received — ${escapeHtml(orderNumber)}</h2>
      <p style="margin:0 0 16px;color:#57486B;font-size:14px;">
        Status: <strong>${escapeHtml(orderStatus)}</strong> · Payment: <strong>${escapeHtml(paymentMethod)}</strong>
      </p>
      <div style="background:#FAF8FB;border:1px solid #E8DFF0;border-radius:8px;padding:14px;margin-bottom:16px;font-size:14px;">
        <p style="margin:4px 0;"><strong>Customer:</strong> ${escapeHtml(customerName)}</p>
        <p style="margin:4px 0;"><strong>Email:</strong> ${escapeHtml(customerEmail || 'Not provided')}</p>
        <p style="margin:4px 0;"><strong>Phone:</strong> ${escapeHtml(customerPhone || 'Not provided')}</p>
        ${
          fullLocation
            ? `<p style="margin:4px 0;"><strong>Delivery Address:</strong> ${escapeHtml(fullLocation)}</p>`
            : ''
        }
        ${
          orderId
            ? `<p style="margin:4px 0;"><strong>Order ID:</strong> ${escapeHtml(orderId)}</p>`
            : ''
        }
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

  const adminAttempt = await sendViaResend({
    apiKey: resendApiKey,
    from: fromEmail,
    to: [STORE_ADMIN_EMAIL],
    subject: `New Order ${orderNumber} (${formattedTotal}) — ${customerName}`,
    html: adminHtml,
    replyTo: isValidEmail(customerEmail) ? customerEmail : undefined,
    label: 'Admin',
  });

  // Email B: Customer Confirmation + Bank Transfer Instructions -> order.customer_email
  if (!isValidEmail(customerEmail)) {
    console.error('[send-order-email] Missing valid customer_email; cannot send customer email:', {
      order_id: orderId || null,
      customerEmail,
    });
    return jsonResponse(
      {
        ok: false,
        error: 'Missing valid customer_email on order.',
        order_id: orderId || null,
        admin_email: adminAttempt,
        customer_email: { attempted: false, ok: false, error: 'Missing valid customer_email' },
      },
      422,
      origin
    );
  }

  const customerHtml = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #E8DFF0;border-radius:12px;color:#1E122B;background:#ffffff;">
      <h2 style="color:#5B21B6;margin:0 0 10px;">Git Varieties and Essentials Store</h2>
      <p style="font-size:15px;">Hello <strong>${escapeHtml(customerName)}</strong>,</p>
      <p style="font-size:14px;color:#4A3B5C;">
        Thank you for shopping with us! We have received your order <strong>${escapeHtml(
          orderNumber
        )}</strong> and it is currently <strong>${escapeHtml(orderStatus)}</strong>.
      </p>

      <div style="background:#FFFBEB;border:1px solid #F3DC96;border-radius:10px;padding:16px;margin:16px 0;">
        <h3 style="margin:0 0 8px;font-size:14px;color:#7C560A;text-transform:uppercase;">
          Bank Transfer Payment Instructions
        </h3>
        <p style="margin:4px 0;font-size:14px;"><strong>Bank Name:</strong> Moniepoint</p>
        <p style="margin:4px 0;font-size:14px;"><strong>Account Number:</strong> <span style="color:#5B21B6;font-weight:700;">5000723301</span></p>
        <p style="margin:4px 0;font-size:14px;"><strong>Account Name:</strong> Git Varieties and Essentials Store</p>
        <p style="margin:8px 0 0;font-size:14px;color:#5B21B6;font-weight:700;">
          Amount to Transfer: ${escapeHtml(formattedTotal)}
        </p>
        <p style="margin:6px 0 0;font-size:12px;color:#7C560A;">
          If you already uploaded your transfer receipt at checkout, our team is verifying it now and will confirm your payment shortly.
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
        Order Total: <span style="color:#5B21B6;">${escapeHtml(formattedTotal)}</span>
      </p>

      <p style="font-size:13px;color:#57486B;margin:0;">
        Track your live order timeline anytime in
        <a href="${CANONICAL_STORE_ORIGIN}/me" style="color:#5B21B6;font-weight:600;">My Orders</a>
        or chat with us on
        <a href="${STORE_WHATSAPP_URL}" style="color:#15803D;font-weight:600;">WhatsApp (09164030736)</a>.
      </p>
    </div>
  `;

  const customerAttempt = await sendViaResend({
    apiKey: resendApiKey,
    from: fromEmail,
    to: [customerEmail],
    subject: 'Thank You! We received your order - Git Varieties',
    html: customerHtml,
    replyTo: STORE_ADMIN_EMAIL,
    label: 'Customer',
  });

  const bothAttempted = adminAttempt.attempted && customerAttempt.attempted;
  if (!bothAttempted) {
    console.error('[send-order-email] One or both emails were not attempted:', {
      order_id: orderId || null,
      adminAttempt,
      customerAttempt,
    });
    return jsonResponse(
      {
        ok: false,
        both_attempted: false,
        order_id: orderId || null,
        admin_email: adminAttempt,
        customer_email: customerAttempt,
      },
      502,
      origin
    );
  }

  if (orderId && db && (adminAttempt.ok || customerAttempt.ok)) {
    await db
      .from('orders')
      .update({ confirmation_email_sent_at: new Date().toISOString() })
      .eq('id', orderId)
      .then(() => undefined, () => undefined);
  }

  return jsonResponse(
    {
      ok: adminAttempt.ok && customerAttempt.ok,
      both_attempted: true,
      order_id: orderId || null,
      order_number: orderNumber,
      admin_email: adminAttempt,
      customer_email: customerAttempt,
    },
    200,
    origin
  );
});
