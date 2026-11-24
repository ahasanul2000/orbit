-- Rollback: a phone number for each shop
-- File: migrations/20261124000000_add_shop_phone.rollback.sql
-- [SHOP · Ahasanul]
--
-- Removes the column 20261124000000_add_shop_phone.sql added (the numbers typed in are lost).
ALTER TABLE public.shops DROP COLUMN IF EXISTS phone;
