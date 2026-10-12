-- [ACCOUNTING · Ahasanul] Undo 20261012000000_add_ai_usage.sql.
--
-- Drops the two AI usage tables and everything in them (every recorded AI
-- reply and the Page owners set for billing). Nothing else in the database is
-- touched. The connected_by value saved on Page connections stays; it is
-- harmless metadata.
--
-- Run it as the same role as the migration:
--   psql "<connection>" -v ON_ERROR_STOP=1 -f migrations/20261012000000_add_ai_usage.rollback.sql
--
-- Safe to run more than once, and safe if the migration never ran.

begin;

drop table if exists public.ai_usage_owners;
drop table if exists public.ai_usage;

commit;
