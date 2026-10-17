-- [COMMON-REPLIES · Ahasanul] Undo 20261015000000_add_common_replies.sql.
--
-- Drops the common_replies table and every reply in it. Nothing else in the
-- database is touched; agents simply go back to answering everything with AI.
--
-- Run it as the same role as the migration:
--   psql "<connection>" -v ON_ERROR_STOP=1 -f migrations/20261015000000_add_common_replies.rollback.sql
--
-- Safe to run more than once, and safe if the migration never ran.

begin;

drop table if exists public.common_replies;

commit;
