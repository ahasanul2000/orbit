-- Migration: Shop pages (a public product page per Facebook Page) and stock
-- that follows orders.
-- File: migrations/20261118000000_add_shop_pages.sql
-- [SHOP · Ahasanul]  Undo: 20261118000000_add_shop_pages.rollback.sql
--
-- Only adds: a new table and one optional column on public.orders. Nothing
-- that exists is changed.

-- 1. One shop per Facebook Page (integration). The slug is the public link:
--    /shop/<slug>. The owner switches it on or off on the Sales page.
CREATE TABLE IF NOT EXISTS public.shops (
  integration_id uuid PRIMARY KEY REFERENCES public.integrations(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE,
  is_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS shops_workspace_idx ON public.shops (workspace_id);

-- 2. How much of each Inventory product an order has taken out of stock, as
--    { "<catalog_item_id>": qty }. Orders made before this stay NULL, which
--    means "not tracked": their stock is never touched. New orders start '{}'.
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS stock_taken jsonb;
ALTER TABLE public.orders ALTER COLUMN stock_taken SET DEFAULT '{}'::jsonb;
