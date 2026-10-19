-- Add explicit specification and warranty fields for products and services in catalog_items
ALTER TABLE public.catalog_items ADD COLUMN IF NOT EXISTS specification TEXT;
ALTER TABLE public.catalog_items ADD COLUMN IF NOT EXISTS warranty TEXT;
