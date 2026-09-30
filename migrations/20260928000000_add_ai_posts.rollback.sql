-- [AI-POSTS · Ahasanul] Undo 20260928000000_add_ai_posts.sql.
--
-- Drops the two AI Posts tables and everything in them (posts, their
-- schedules and results, and the chat history). Nothing else in the
-- database is touched. Messages go first because they point at posts.
--
-- Run it as the same role as the migration:
--   psql "<connection>" -v ON_ERROR_STOP=1 -f migrations/20260928000000_add_ai_posts.rollback.sql
--
-- Safe to run more than once, and safe if the migration never ran.

begin;

drop table if exists public.ai_post_messages;
drop table if exists public.ai_posts;

commit;
