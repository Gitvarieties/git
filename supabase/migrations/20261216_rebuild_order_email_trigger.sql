-- Clean rebuild of new-order email database trigger using pg_net
-- 1. Enable pg_net extension if not already enabled
CREATE EXTENEXTENSIONEXTENSIONSION IF NOT EXISTS pg_net;

-- 2. Remove ALL old email/notify/send-order triggers on public.orders and functions in public schema
DO $$
DECLARE
  trg record;
  fn record;
BEGIN
  FOR trg IN
    SELECT t.tgname
    FROM pg_trigger tlt
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'orders'
      AND NOT t.tgisinternal
      AND (
        t.tgname ILIKE '%send%order%t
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
        p.proname ILIKE '%send%order%'
        OR p.proname ILIKE '%notify%'
        OR p.proname ILIKE '%email%'
      )
  LOOP
    EXECUTE format('DROP FUNCTION IF EXISTS public.%I(%s) CASCADE;', fn.proname, fn.args);
  END LOOP;
END $$;

-- 3. Ensure postgres/roles can use net schema for pg_net
DO $$
BEGIN
  GRANT USAGE ON SCHEMA net TO postgres, anon, authenticated, service_role;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- 4. Clean trigger function running as postgres (SECURITY DEFINER bypasses RLS)
CREATE OR REPLACE FUNCTION public.trigger_send_order_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, net, extensions
AS $$
BEGIN
  PERFORM net.http_post(
    url := 'https://bwdmevecmimormzumqfo.supabase.co/functions/v1/send-order-email',
    body := jsonb_build_object('record', to_jsonb(NEW)),
    headers := jsonb_build_object('Content-Type', 'application/json'),
    timeout_milliseconds := 5000
  );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'trigger_send_order_email failed for order %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

-- 5. Single AFTER INSERT trigger on public.orders
CREATE TRIGGER on_order_inserted_send_email
  AFTER INSERT ON public.orders
  FOR EACH ROW
  EXECUTEXECUTEEXECUTEXECUTEEE FUNCTION public.trigger_send_order_email();
