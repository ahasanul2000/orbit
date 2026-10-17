-- [BYOK · Ahasanul] Undo 20261017100000_add_workspace_ai_keys.sql.
--
-- Drops the two tables: every workspace's saved AI keys and its AI source
-- choice. Nothing else is touched; every workspace goes back to Orbit AI.
--
-- Run it as the same role as the migration:
--   psql "<connection>" -v ON_ERROR_STOP=1 -f migrations/20261017100000_add_workspace_ai_keys.rollback.sql
--
-- Safe to run more than once, and safe if the migration never ran.

begin;

drop table if exists public.workspace_ai_settings;
drop table if exists public.workspace_ai_keys;

commit;
