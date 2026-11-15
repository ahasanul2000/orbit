-- Rollback: Order messages after 24 hours — Meta utility templates
-- File: migrations/20261115000000_add_order_meta_templates.rollback.sql
-- [ORDERS · Ahasanul]
--
-- Removes the record of which templates were sent to Meta. The templates
-- themselves stay at Meta (delete them in Meta Business Suite if needed).

DROP TABLE IF EXISTS public.order_meta_templates;
