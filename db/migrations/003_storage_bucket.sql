-- Creates the public bucket for product photos on Supabase, so the owner never has to.
-- Does nothing on plain Postgres (no storage schema) and never fails the deploy.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    BEGIN
      INSERT INTO storage.buckets (id, name, public)
      VALUES ('product-images', 'product-images', true)
      ON CONFLICT (id) DO UPDATE SET public = true;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Could not create storage bucket product-images: %', SQLERRM;
    END;
  END IF;
END $$;
