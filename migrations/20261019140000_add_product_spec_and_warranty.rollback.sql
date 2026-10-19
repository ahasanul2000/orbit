-- Rollback specification and warranty fields from catalog_items
ALTER TABLE public.catalog_items DROP COLUMN IF EXISTS specification;
ALTER TABLE public.catalog_items DROP COLUMN IF EXISTS warranty;
