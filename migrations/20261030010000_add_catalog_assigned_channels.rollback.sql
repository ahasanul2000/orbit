-- Rollback: Remove assigned_channels and index from catalog_items

DROP INDEX IF EXISTS public.idx_catalog_items_assigned_channels;

ALTER TABLE public.catalog_items
DROP COLUMN IF EXISTS assigned_channels;

