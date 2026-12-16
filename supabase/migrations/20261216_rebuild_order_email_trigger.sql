-- Clean order-email database trigger (pg_net -> send-order-email)
-- Sends Authorization: Bearer <anon key>, apikey: <anon key>, and Content-Type: application/json
-- using the public publishable/anon key from frontend config (src/lib/supabase.ts / VITE_SUPABASE_ANON_KEY).
-- Never uses service_role or Vault secrets. Safe to re-run (idempotent).

-- 1. Enable pg_net extension if not already enabled
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 2. Log table for pg_net enqueue attempts and errors (RLS-protected, admin read-only)
CREATE TABLE IF NOT EXISTS public.order_email_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id text NOT NULL,
  pg_net_request_id bigint,
  status text NOT NULL DEFAULT 'queued',
  status_code integer,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON TABLE public.order_email_logs TO authenticated;
ALTER TABLE public.order_email_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin read order email logs" ON public.order_email_logs;
CREATE POLICY "Admin read order email logs"
  ON public.order_email_logs
  FOR SELECT
  TO authenticated
  USING (auth.jwt() ->> 'email' = 'gitvarieties@gmail.com');

-- 3. Remove all old send-order / notify / email triggers on public.orders and trigger functions
DO $$
DECLARE
  trg record;
  fn record;
BEGIN
  FOR trg IN
    SELECT t.tgname
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'orders'
      AND NOT t.tgisinternal
      AND (
        t.tgname ILIKE '%send%order%'
        OR t.tgname ILIKE '%notify%'
        OR t.tgname ILIKE '%email%'
      )
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.orders CASCADE;', trg.tgname);
  END LOOP;

  FOR fn IN
    SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND (
        p.proname IN ('notify_order_inserted', 'trigger_send_order_email', 'enqueue_order_email')
        OR (
          p.prorettype = 'trigger'::regtype
          AND (
            p.proname ILIKE '%send%order%'
            OR p.proname ILIKE '%notify%'
            OR p.proname ILIKE '%email%'
          )
        )
      )
  LOOP
    EXECUTE format('DROP FUNCTION IF EXISTS public.%I(%s) CASCADE;', fn.proname, fn.args);
  END LOOP;
END $$;

-- 4. Ensure roles can resolve the net schema for pg_net
DO $$
BEGIN
  GRANT USAGE ON SCHEMA net TO postgres, anon, authenticated, service_role;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'notify_order_inserted migration: skipped net schema grant (%).', SQLERRM;
END $$;

-- 5. Trigger function running as postgres (SECURITY DEFINER bypasses RLS)
CREATE OR REPLACE FUNCTION public.notify_order_inserted()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, net, extensions
AS $$
DECLARE
  v_url text := 'https://bwdmevecmimormzumqfo.supabase.co/functions/v1/send-order-email';
  -- Public publishable/anon key matching frontend VITE_SUPABASE_ANON_KEY default in src/lib/supabase.ts
  v_anon_key text := 'sb_publishable_r156Ucr_KMnxbT9Ny1Trzg_Tzrr2UyZ';
  v_request_id bigint;
  v_order_id text := COALESCE(to_jsonb(NEW)->>'id', '');
BEGIN
  SELECT net.http_post(
    url := v_url,
    body := jsonb_build_object('record', to_jsonb(NEW)),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || v_anon_key,
      'apikey', v_anon_key,
      'Content-Type', 'application/json'
    ),
    timeout_milliseconds := 5000
  )
  INTO v_request_id;

  IF v_request_id IS NULL THEN
    RAISE NOTICE 'notify_order_inserted: pg_net returned NULL request_id for order %', v_order_id;
    BEGIN
      INSERT INTO public.order_email_logs (order_id, pg_net_request_id, status, error_message)
      VALUES (v_order_id, NULL, 'error', 'pg_net returned NULL request_id');
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'notify_order_inserted: failed to log NULL request_id (%).', SQLERRM;
    END;
  ELSE
    RAISE NOTICE 'notify_order_inserted: queued pg_net request_id=% for order %', v_request_id, v_order_id;
    BEGIN
      INSERT INTO public.order_email_logs (order_id, pg_net_request_id, status)
      VALUES (v_order_id, v_request_id, 'queued');
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'notify_order_inserted: failed to write order_email_logs (%).', SQLERRM;
    END;
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'notify_order_inserted: pg_net POST failed for order %: %', v_order_id, SQLERRM;
  BEGIN
    INSERT INTO public.order_email_logs (order_id, pg_net_request_id, status, error_message)
    VALUES (v_order_id, NULL, 'error', SQLERRM);
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  ALTER FUNCTION public.notify_order_inserted() OWNER TO postgres;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'notify_order_inserted: keeping current owner (insufficient privilege to alter to postgres).';
END $$;

-- 6. Attach single AFTER INSERT trigger on public.orders
CREATE TRIGGER on_order_inserted_send_email
  AFTER INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_order_inserted();

-- Check actual HTTP status and response body from pg_net after inserting a test order:
-- SELECT l.order_id, l.pg_net_request_id, l.status, r.status_code, r.content, r.error_msg, l.created_at
-- FROM public.order_email_logs l
-- LEFT JOIN net._http_response r ON r.id = l.pg_net_request_id
-- ORDER BY l.created_at DESC
-- LIMIT 10;
