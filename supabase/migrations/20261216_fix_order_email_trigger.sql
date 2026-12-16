-- Fix enqueue_order_email() and send_order_email_after_insert trigger on public.orders
-- Serializes full NEW order row cleanly (using to_jsonb so column differences never fail inserts)
-- and prevents pg_net errors from ever blocking order creation.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS confirmation_email_sent_at timestamptz;

CREATE OR REPLACE FUNCTION public.enqueue_order_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  row_json jsonb;
  payload jsonb;
  fn_url text := 'https://bwdmevecmimormzumqfo.supabase.co/functions/v1/send-order-email';
  req_headers jsonb := jsonb_build_object(
    'Content-Type', 'application/json'
  );
  has_pg_net boolean := false;
BEGIN
  row_json := to_jsonb(NEW);

  payload := jsonb_build_object(
    'order_id', NEW.id,
    'order_number', COALESCE(row_json->>'order_number', ''),
    'customer_name', COALESCE(row_json->>'customer_name', ''),
    'customer_email', COALESCE(row_json->>'customer_email', ''),
    'customer_phone', COALESCE(row_json->>'customer_phone', row_json->>'phone', ''),
    'total', COALESCE(
      NULLIF(row_json->>'total', '')::numeric,
      NULLIF(row_json->>'total_ngn', '')::numeric,
      0
    ),
    'items', COALESCE(row_json->'items', '[]'::jsonb),
    'payment_method', COALESCE(row_json->>'payment_method', 'Bank Transfer'),
    'status', COALESCE(row_json->>'status', 'Awaiting Verification'),
    'address', COALESCE(row_json->>'address', row_json->>'customer_address', ''),
    'city', COALESCE(row_json->>'city', ''),
    'source', 'pg_net_trigger'
  );

  SELECT EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'net' AND p.proname = 'http_post'
  ) INTO has_pg_net;

  IF has_pg_net THEN
    BEGIN
      PERFORM net.http_post(
        url := fn_url,
        headers := req_headers,
        body := payload
      );
    EXCEPTION WHEN OTHERS THEN
      -- Never block customer order insert if pg_net queue or network fails
      RAISE WARNING 'enqueue_order_email net.http_post failed: %', SQLERRM;
    END;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS send_order_email_after_insert ON public.orders;
CREATE TRIGGER send_order_email_after_insert
  AFTER INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enqueue_order_email();
