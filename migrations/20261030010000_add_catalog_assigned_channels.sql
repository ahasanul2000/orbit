-- Migration: Add assigned_channels to catalog_items
-- Allows products and services to be assigned to specific channels (e.g. Facebook Pages, WhatsApp)
-- or kept as Common/Global products across all channels (when empty array).

ALTER TABLE public.catalog_items
ADD COLUMN IF NOT EXISTS assigned_channels jsonb DEFAULT '[]'::jsonb;

-- GIN Index for fast channel membership queries
CREATE INDEX IF NOT EXISTS idx_catalog_items_assigned_channels
ON public.catalog_items USING gin (assigned_channels);

