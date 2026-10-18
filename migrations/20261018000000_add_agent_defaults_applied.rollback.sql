-- [AGENT-DEFAULTS · Ahasanul] Undo 20261018000000_add_agent_defaults_applied.sql.
--
-- Drops the marker table only. Replies already added stay; the next new agent
-- in each workspace would add the defaults again.
--
--   psql "<connection>" -v ON_ERROR_STOP=1 -f migrations/20261018000000_add_agent_defaults_applied.rollback.sql

begin;

drop table if exists public.workspace_agent_defaults_applied;

commit;
