-- Migration: a phone number for each shop
-- File: migrations/20261124000000_add_shop_phone.sql
-- [SHOP · Ahasanul]  Undo: 20261124000000_add_shop_phone.rollback.sql
--
-- Only adds one optional column; nothing that exists is changed. The owner
-- types it on the Shop page's Shops tab (01XXXXXXXXX).
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS phone text;
