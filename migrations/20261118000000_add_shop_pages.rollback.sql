-- Rollback: Shop pages
-- File: migrations/20261118000000_add_shop_pages.rollback.sql
-- [SHOP · Ahasanul]
--
-- Removes what 20261118000000_add_shop_pages.sql added. Orders placed from a
-- shop stay (they are ordinary orders). Stock already taken by orders is not
-- put back; Inventory keeps its current numbers.

ALTER TABLE public.orders DROP COLUMN IF EXISTS stock_taken;
DROP TABLE IF EXISTS public.shops;
