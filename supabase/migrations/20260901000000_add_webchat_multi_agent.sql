-- Additive Web Chat multi-agent support. Existing agent_deployments rows remain
-- untouched so WhatsApp, Messenger, Instagram, TikTok and legacy Web Chat keep
-- their current one-agent-per-integration behaviour.

create table if not exists public.webchat_agent_deployments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  integration_id uuid not null references public.integrations(id) on delete cascade,
  agent_id uuid not null references public.ai_agents(id) on delete cascade,
  is_enabled boolean not null default true,
  channel_instructions text not null default '',
  business_hours jsonb not null default '{"always":true,"tz":"UTC"}'::jsonb,
  handoff_keywords text[] not null default array['human', 'agent', 'representative']::text[],
  handoff_message text not null default 'A human teammate will take it from here — hang tight!',
  out_of_hours_message text not null default 'Thanks for reaching out! We''ll reply during business hours.',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint webchat_agent_deployments_integration_agent_key unique (integration_id, agent_id)
);

create index if not exists webchat_agent_deployments_workspace_idx
  on public.webchat_agent_deployments(workspace_id);
create index if not exists webchat_agent_deployments_active_idx
  on public.webchat_agent_deployments(integration_id, is_enabled);

alter table public.conversations
  add column if not exists selected_agent_id uuid null references public.ai_agents(id) on delete set null,
  add column if not exists selected_agent_name text null;

create index if not exists conversations_selected_agent_idx
  on public.conversations(selected_agent_id)
  where selected_agent_id is not null;

-- Keep workspace boundaries enforceable even if a client bypasses the app UI.
create or replace function public.validate_webchat_agent_deployment_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.integrations integration
    where integration.id = new.integration_id
      and integration.workspace_id = new.workspace_id
      and integration.provider = 'webchat'
  ) then
    raise exception 'Web Chat integration must belong to the deployment workspace';
  end if;
  if not exists (
    select 1 from public.ai_agents agent
    where agent.id = new.agent_id
      and agent.workspace_id = new.workspace_id
  ) then
    raise exception 'AI agent must belong to the deployment workspace';
  end if;
  return new;
end;
$$;

create trigger validate_webchat_agent_deployment_scope_trigger
before insert or update on public.webchat_agent_deployments
for each row execute function public.validate_webchat_agent_deployment_scope();

create or replace function public.validate_conversation_selected_agent_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.selected_agent_id is not null and not exists (
    select 1 from public.ai_agents agent
    where agent.id = new.selected_agent_id
      and agent.workspace_id = new.workspace_id
  ) then
    raise exception 'Selected AI agent must belong to the conversation workspace';
  end if;
  return new;
end;
$$;

create trigger validate_conversation_selected_agent_scope_trigger
before insert or update of selected_agent_id, workspace_id on public.conversations
for each row execute function public.validate_conversation_selected_agent_scope();

-- Preserve existing Web Chat deployments as selectable entries. The source
-- rows deliberately remain in place as a rollback-safe legacy fallback.
insert into public.webchat_agent_deployments (
  workspace_id,
  integration_id,
  agent_id,
  is_enabled,
  business_hours,
  handoff_keywords,
  handoff_message,
  out_of_hours_message,
  created_at,
  updated_at
)
select
  deployment.workspace_id,
  deployment.integration_id,
  deployment.agent_id,
  deployment.is_enabled,
  deployment.business_hours,
  deployment.handoff_keywords,
  deployment.handoff_message,
  deployment.out_of_hours_message,
  deployment.created_at,
  deployment.updated_at
from public.agent_deployments as deployment
join public.integrations as integration on integration.id = deployment.integration_id
where integration.provider = 'webchat'
on conflict (integration_id, agent_id) do nothing;

alter table public.webchat_agent_deployments enable row level security;

grant select, insert, update, delete
on table public.webchat_agent_deployments
to authenticated;

grant all privileges
on table public.webchat_agent_deployments
to service_role;

create policy "Workspace members can view Web Chat agent deployments"
on public.webchat_agent_deployments
for select
using (
  exists (
    select 1
    from public.workspace_members member
    where member.workspace_id = webchat_agent_deployments.workspace_id
      and member.user_id = auth.uid()
  )
);

create policy "Workspace admins can manage Web Chat agent deployments"
on public.webchat_agent_deployments
for all
using (
  exists (
    select 1
    from public.workspace_members member
    where member.workspace_id = webchat_agent_deployments.workspace_id
      and member.user_id = auth.uid()
      and member.role in ('owner', 'admin')
  )
)
with check (
  exists (
    select 1
    from public.workspace_members member
    where member.workspace_id = webchat_agent_deployments.workspace_id
      and member.user_id = auth.uid()
      and member.role in ('owner', 'admin')
  )
);
