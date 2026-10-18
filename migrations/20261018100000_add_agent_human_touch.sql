-- [HUMAN-TOUCH · Ahasanul] Per-agent switches that make automatic replies feel
-- like a person typing: address the customer as Sir/Ma'am from their name,
-- show "typing…" with a short natural pause, and send a long reply as a few
-- short messages.
--
-- Additive only: one new table, nothing existing is altered. An agent without
-- a row has everything on; a row is saved only when someone changes a switch.
-- Run this as the role the app connects with.

create table if not exists public.agent_human_touch (
  agent_id uuid primary key references public.ai_agents(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  address_by_name boolean not null default true,
  typing_delay boolean not null default true,
  split_messages boolean not null default true,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
