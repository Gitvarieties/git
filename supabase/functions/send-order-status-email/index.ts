import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const STORE_ADMIN_EMAIL = 'gitvarieties@gmail.com';
const CANONICAL_STORE_ORIGIN = 'https://gitvarieties.com';
const STORE_WHATSAPP_URL = 'https://wa.me/2349164030736';

const DEFAULT_ALLOWED_ORIGINS = new Set<string>([
  'https://gitvarieties.com',
  'https://www.gitvarieties.com',
  'https://ais-dev-xntyoyrgd6c53bhrghymid-388105022223.europe-west2.run.app',
  'https://ais-pre-xntyoyrgd6c53bhrghymid-388105022223.europe-west2.run.app',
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
  if (origin && allowed.has(origin)) {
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
    .replace(/"/g, '&quot;');
}

async function verifyAdmin(
  authHeader: string | null
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Admin sign-in is required.' };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    return { ok: false, status: 401, error: 'Invalid admin session token.' };
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').trim();
  const supabaseAnonKey = (Deno.env.get('SUPABASE_ANON_KEY') ?? '').trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      status: 500,
      error: 'Authentication verification service is not configured.',
    };
  }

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
}

function getStatusMessage(newStatus: string): string {
  switch (newStatus) {
    case 'Paid':
      return 'Your bank transfer has been confirmed as Paid.';
    case 'Processing':
      return 'Your payment is confirmed and your order is now being processed and packed.';
    case 'Shipped':
      return 'Great news! Your order has been shipped and is on the way to you.';
    case 'Ready for Pickup':
      return 'Your order is packed and ready for pickup at our shop (8, Abiodun Aina, Abule Taylor, Lagos).';
    case 'Delivered':
      return 'Your order has been marked as Delivered. Thank you for shopping with Git Varieties and Essentials Store!';
    default:
      return `Your order status has been updated to: ${newStatus}.`;
  }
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
    return jsonResponse({ error: 'Method not allowed.' }, 405, origin);
  }

  const cors = getCorsHeaders(origin);
  if (origin && !cors['Access-Control-Allow-Origin']) {
    return jsonResponse({ error: 'Origin not allowed.' }, 403, origin);
  }

  const authResult = await verifyAdmin(req.headers.get('authorization'));
  if (!authResult.ok) {
    return jsonResponse({ error: authResult.error }, authResult.status, origin);
  }

  let body: { order_id?: unknown; new_status?: unknown };
  try {
    body = (await req.json()) as { order_id?: unknown; new_status?: unknown };
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400, origin);
  }

  const orderId =
    typeof body?.order_id === 'string'
      ? body.order_id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128)
      : '';
  const newStatus =
    typeof body?.new_status === 'string' ? body.new_status.trim().slice(0, 80) : '';

  if (!orderId || !newStatus) {
    return jsonResponse(
      { error: 'Both order_id and new_status are required.' },
      400,
      origin
    );
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').trim();
  const serviceKey = (
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
    Deno.env.get('SUPABASE_ANON_KEY') ||
    ''
  ).trim();

  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ error: 'Supabase configuration missing.' }, 500, origin);
  }

  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: orderRow, error: orderErr } = await db
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();

  if (orderErr || !orderRow) {
    return jsonResponse(
      { ok: false, error: 'Order not found.' },
      404,
      origin
    );
  }

  const row = orderRow as Record<string, unknown>;
  const customerName = String(
    row.customer_name ?? row.customerName ?? 'Valued Customer'
  ).trim();
  const customerEmail = String(
    row.customer_email ?? row.customerEmail ?? ''
  ).trim();
  const orderNumber = String(
    row.order_number ??
      row.orderNumber ??
      `GV-${orderId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`
  ).trim();
  const totalAmount = Number(row.total ?? row.total_ngn ?? row.totalNgn ?? 0);
  const formattedTotal = `₦${new Intl.NumberFormat('en-NG').format(
    Math.round(totalAmount)
  )}`;

  const resendApiKey = (Deno.env.get('RESEND_API_KEY') ?? '').trim();
  const fromEmail = (
    Deno.env.get('ORDER_STATUS_FROM_EMAIL') ||
    'Git Varieties Store <orders@gitvarieties.com>'
  ).trim();

  if (!resendApiKey || !customerEmail || !customerEmail.includes('@')) {
    return jsonResponse(
      {
        ok: true,
        sent: false,
        order_id: orderId,
        new_status: newStatus,
        message: !customerEmail
          ? 'Status updated (no customer email on order).'
          : 'Status updated (email provider secret not configured).',
      },
      200,
      origin
    );
  }

  const statusNote = getStatusMessage(newStatus);
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #E8DFF0;border-radius:12px;color:#1E122B;">
      <h2 style="color:#5B21B6;margin:0 0 12px;">Git Varieties and Essentials Store</h2>
      <p>Hello ${escapeHtml(customerName)},</p>
      <p>${escapeHtml(statusNote)}</p>
      <div style="background:#FAF8FB;border:1px solid #E8DFF0;border-radius:8px;padding:14px;margin:16px 0;">
        <p style="margin:4px 0;"><strong>Order ID:</strong> ${escapeHtml(orderNumber)}</p>
        <p style="margin:4px 0;"><strong>Current Status:</strong> ${escapeHtml(newStatus)}</p>
        <p style="margin:4px 0;"><strong>Order Total:</strong> ${escapeHtml(formattedTotal)}</p>
      </div>
      <p style="font-size:13px;color:#57486B;">
        You can view your live order timeline anytime in <a href="${CANONICAL_STORE_ORIGIN}/me" style="color:#5B21B6;">My Orders</a> or chat with us on <a href="${STORE_WHATSAPP_URL}" style="color:#5B21B6;">WhatsApp (09164030736)</a>.
      </p>
    </div>
  `;

  try {
    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [customerEmail],
        subject: `Order ${orderNumber} Update: ${newStatus} — Git Varieties`,
        html,
      }),
    });

    if (!emailRes.ok) {
      const errBody = await emailRes.text().catch(() => '');
      return jsonResponse(
        {
          ok: true,
          sent: false,
          order_id: orderId,
          new_status: newStatus,
          message: `Status updated; email delivery skipped (${errBody.slice(0, 120)}).`,
        },
        200,
        origin
      );
    }

    return jsonResponse(
      {
        ok: true,
        sent: true,
        order_id: orderId,
        new_status: newStatus,
      },
      200,
      origin
    );
  } catch {
    return jsonResponse(
      {
        ok: true,
        sent: false,
        order_id: orderId,
        new_status: newStatus,
        message: 'Status updated; email request could not complete.',
      },
      200,
      origin
    );
  }
});
