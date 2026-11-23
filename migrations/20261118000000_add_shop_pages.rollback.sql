-- Rollback: Shop pages
-- File: migrations/20261118000000_add_shop_pages.rollback.sql
-- [SHOP · Ahasanul]
--
-- Removes what 20261118000000_add_shop_pages.sql added (and the phone index). Orders placed from a
-- shop stay (they are ordinary orders). Stock already taken by orders is not
-- put back; Inventory keeps its current numbers.

DROP INDEX IF EXISTS public.orders_workspace_phone_key_idx;
ALTER TABLE public.orders DROP COLUMN IF EXISTS stock_taken;
DROP TABLE IF EXISTS public.shops;
