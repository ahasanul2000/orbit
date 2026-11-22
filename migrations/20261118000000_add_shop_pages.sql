-- Migration: Shop pages (a public product page per Facebook Page) and stock
-- that follows orders.
-- File: migrations/20261118000000_add_shop_pages.sql
-- [SHOP · Ahasanul]  Undo: 20261118000000_add_shop_pages.rollback.sql
--
-- Only adds: a new table, one optional column and one index on public.orders.
-- Nothing that exists is changed.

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

-- 3. [SALES · Ahasanul] A customer's orders by phone number (the customer
--    record on the Orders and Sales pages). The key is the number's last 10
--    digits, Bangla digits read as English; it must stay exactly as
--    phoneKeySql() in src/features/sales/types.ts writes it.
CREATE INDEX IF NOT EXISTS orders_workspace_phone_key_idx ON public.orders (
  workspace_id,
  (right(regexp_replace(translate(coalesce(phone, ''), '০১২৩৪৫৬৭৮৯', '0123456789'), '\D', '', 'g'), 10))
);
