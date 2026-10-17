-- [COMMON-REPLIES · Ahasanul] Common replies: fixed answers to common
-- questions (location, EMI, opening hours…). When a customer's message
-- matches a keyword, the answer goes out at once instead of asking the AI:
-- instant, consistent, and free.
--
-- Additive only: one new table, nothing existing is altered. Access is
-- checked in the server functions (workspace membership), so the table
-- carries no RLS policies — run this as the role the app connects with so
-- that role owns it.

create table if not exists public.common_replies (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  -- Words or phrases that trigger it, any of them (Bangla or English).
  keywords text[] not null default '{}'::text[],
  reply text not null,
  -- The agents it answers for. Empty means every agent in the workspace.
  agent_ids uuid[] not null default '{}'::uuid[],
  -- short: only when the message is short (a long question goes to the AI);
  -- anywhere: whenever a keyword appears.
  match_mode text not null default 'short' check (match_mode in ('short', 'anywhere')),
  is_enabled boolean not null default true,
  use_count integer not null default 0,
  last_used_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists common_replies_workspace_idx
  on public.common_replies (workspace_id)
  where is_enabled;
