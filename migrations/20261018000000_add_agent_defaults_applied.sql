-- [AGENT-DEFAULTS · Ahasanul] Remembers which workspaces already received the
-- platform's default common replies, so they are added once (with the
-- workspace's first new agent) and never again, even if the workspace later
-- deletes them.
--
-- Additive only: one new table, nothing existing is altered. The defaults
-- themselves live in platform_settings (key "agent_defaults"), set by a
-- platform admin. Run this as the role the app connects with.

create table if not exists public.workspace_agent_defaults_applied (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  replies_added_at timestamptz not null default now(),
  replies_added integer not null default 0
);

-- Workspaces that already have agents are left as they are: they never get
-- the default replies, only workspaces making their first agent from now on.
insert into public.workspace_agent_defaults_applied (workspace_id)
select distinct workspace_id from public.ai_agents
on conflict (workspace_id) do nothing;
