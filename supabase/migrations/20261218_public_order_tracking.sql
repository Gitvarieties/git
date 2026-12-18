-- Safe public order tracking RPC for /track-order
-- Keeps public.orders protected by RLS (anon users cannot read emails, phones, addresses, or receipts).
-- Does NOT alter public.orders columns or change the existing order_number format (e.g. GV-24C5E1).

CREATE OR REPLACE FUNCTION public.track_order_by_number(p_code text)
RETURNS TABLE (
  order_number text,
  created_at timestamptz,
  customer_name text,
  status text,
  total numeric,
  items jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text;
BEGIN
  v_code := UPPER(LTRIM(TRIM(COALESCE(p_code, '')), '#'));

  -- Require an exact order code (e.g. GV-24C5E1) and block wildcards or short-prefix enumeration
  IF length(v_code) < 5 OR length(v_code) > 64 OR v_code !~ '^[A-Z0-9-]+$' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    computed.resolved_order_number AS order_number,
    o.created_at::timestamptz AS created_at,
    COALESCE(NULLIF(TRIM(computed.row_json->>'customer_name'), ''), 'Customer')::text AS customer_name,
    COALESCE(NULLIF(TRIM(computed.row_json->>'status'), ''), 'Awaiting Verification')::text AS status,
    COALESCE(
      NULLIF(computed.row_json->>'total', '')::numeric,
      NULLIF(computed.row_json->>'total_ngn', '')::numeric,
      0
    ) AS total,
    COALESCE(computed.row_json->'items', '[]'::jsonb) AS items
  FROM public.orders o
  CROSS JOIN LATERAL (
    SELECT
      to_jsonb(o) AS row_json,
      COALESCE(
        NULLIF(TRIM(to_jsonb(o)->>'order_number'), ''),
        NULLIF(TRIM(to_jsonb(o)->>'orderNumber'), ''),
        NULLIF(TRIM(to_jsonb(o)->>'order_ref'), ''),
        CASE
          WHEN o.id::text ~* '^(HOO|GV)-' THEN UPPER(o.id::text)
          ELSE 'GV-' || UPPER(LEFT(regexp_replace(o.id::text, '[^a-zA-Z0-9]', '', 'g'), 6))
        END
      )::text AS resolved_order_number
  ) AS computed
  WHERE UPPER(computed.resolved_order_number) = v_code
  ORDER BY o.created_at DESC NULLS LAST
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.track_order_by_number(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_order_by_number(text) TO anon, authenticated;
