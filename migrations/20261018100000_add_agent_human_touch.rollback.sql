-- [HUMAN-TOUCH · Ahasanul] Undo 20261018100000_add_agent_human_touch.sql.
--
-- Drops the switches table. Replies then use the defaults (everything on).
--
--   psql "<connection>" -v ON_ERROR_STOP=1 -f migrations/20261018100000_add_agent_human_touch.rollback.sql

begin;

drop table if exists public.agent_human_touch;

commit;
