-- Payment receipt storage bucket ("receipts") + orders.receipt_url column
-- Safe to run multiple times; does NOT create a duplicate column if a receipt column already exists.

-- 1. Add a single receipt_url column on public.orders only if no receipt/proof column exists yet
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'orders'
      AND column_name IN (
        'receipt_url',
        'payment_proof',
        'payment_proof_url',
        'payment_receipt',
        'receipt_data_url'
      )
  ) THEN
    ALTER TABLE public.orders ADD COLUMN receipt_url text;
  END IF;
END
$$;

-- 2. Ensure the public "receipts" Storage bucket exists with safe size (5 MB) and file-type limits
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'receipts',
  'receipts',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

-- 3. Storage access policies for bucket "receipts"
-- Public bucket serves exact file URLs via /storage/v1/object/public/receipts/...
-- Keeping SELECT scoped to authenticated owners & admin prevents anonymous listing of all receipts.
DROP POLICY IF EXISTS "Customers upload own receipts" ON storage.objects;
CREATE POLICY "Customers upload own receipts"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'receipts'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Owners and admin read receipts metadata" ON storage.objects;
CREATE POLICY "Owners and admin read receipts metadata"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'receipts'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'gitvarieties@gmail.com'
    )
  );

DROP POLICY IF EXISTS "Admin delete receipts" ON storage.objects;
CREATE POLICY "Admin delete receipts"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'receipts'
    AND lower(coalesce(auth.jwt() ->> 'email', '')) = 'gitvarieties@gmail.com'
  );

-- Refresh PostgREST schema cache so the new column is immediately writable
NOTIFY pgrst, 'reload schema';
