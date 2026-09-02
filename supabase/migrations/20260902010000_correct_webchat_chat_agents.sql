-- Correct Web Chat architecture after 20260902000000:
--   one existing AI agent deployment owns model/knowledge/tools/main prompt
--   one to three fixed Chat Agent profiles add Web Chat role instructions
-- This safely reverses the temporary system-agent design from 20260902000000.

drop function if exists public.configure_fixed_webchat_agents(uuid, uuid, jsonb);
drop function if exists public.disable_fixed_webchat_agents(uuid, uuid);

drop trigger if exists create_fixed_webchat_agents_for_workspace_trigger on public.workspaces;
drop function if exists public.create_fixed_webchat_agents_for_workspace();

drop trigger if exists protect_fixed_webchat_agents_trigger on public.ai_agents;
drop function if exists public.protect_fixed_webchat_agents();

-- These are only the temporary platform-created rows. Normal subscriber AI
-- agents always have system_key = null and are not touched. Guard the cleanup
-- so this corrective migration is also safe to retry manually.
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'ai_agents'
      and column_name = 'system_key'
  ) then
    execute $cleanup$
      delete from public.ai_agents
      where system_key in ('support', 'customer', 'billing')
    $cleanup$;
  end if;
end;
$$;

drop function if exists public.insert_fixed_webchat_agents(uuid);
drop index if exists public.ai_agents_workspace_system_key_key;

alter table public.ai_agents
  drop constraint if exists ai_agents_system_key_check;

alter table public.ai_agents
  drop column if exists system_key;

-- The temporary multi-AI-agent table is not part of the corrected design.
-- Its original agent_deployments rows were retained by the previous migration.
drop table if exists public.webchat_agent_deployments;
drop function if exists public.validate_webchat_agent_deployment_scope();

create table if not exists public.webchat_chat_agents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  integration_id uuid not null references public.integrations(id) on delete cascade,
  agent_id uuid not null references public.ai_agents(id) on delete cascade,
  agent_key text not null,
  instructions text not null,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint webchat_chat_agents_agent_key_check
    check (agent_key in ('support', 'customer', 'billing')),
  constraint webchat_chat_agents_instructions_check
    check (length(trim(instructions)) between 1 and 4000),
  constraint webchat_chat_agents_integration_key_key
    unique (integration_id, agent_key)
);

create index if not exists webchat_chat_agents_workspace_idx
  on public.webchat_chat_agents(workspace_id);

create index if not exists webchat_chat_agents_enabled_idx
  on public.webchat_chat_agents(integration_id, is_enabled);

alter table public.conversations
  add column if not exists selected_chat_agent_key text null,
  add column if not exists selected_chat_agent_name text null;

alter table public.conversations
  drop constraint if exists conversations_selected_chat_agent_key_check;

alter table public.conversations
  add constraint conversations_selected_chat_agent_key_check
  check (
    selected_chat_agent_key is null
    or selected_chat_agent_key in ('support', 'customer', 'billing')
  );

create or replace function public.validate_webchat_chat_agent_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.integrations integration
    where integration.id = new.integration_id
      and integration.workspace_id = new.workspace_id
      and integration.provider = 'webchat'
  ) then
    raise exception 'Web Chat integration must belong to the workspace';
  end if;

  if not exists (
    select 1
    from public.ai_agents agent
    where agent.id = new.agent_id
      and agent.workspace_id = new.workspace_id
      and agent.is_active = true
  ) then
    raise exception 'An active AI agent from this workspace is required';
  end if;

  if not exists (
    select 1
    from public.agent_deployments deployment
    where deployment.integration_id = new.integration_id
      and deployment.workspace_id = new.workspace_id
      and deployment.agent_id = new.agent_id
  ) then
    raise exception 'The AI agent must own this Web Chat deployment';
  end if;

  return new;
end;
$$;

drop trigger if exists validate_webchat_chat_agent_scope_trigger
  on public.webchat_chat_agents;

create trigger validate_webchat_chat_agent_scope_trigger
before insert or update on public.webchat_chat_agents
for each row execute function public.validate_webchat_chat_agent_scope();

alter table public.webchat_chat_agents enable row level security;

grant select, insert, update, delete
on table public.webchat_chat_agents
to authenticated;

grant all privileges
on table public.webchat_chat_agents
to service_role;

drop policy if exists "Workspace members can view Web Chat chat agents"
  on public.webchat_chat_agents;
create policy "Workspace members can view Web Chat chat agents"
on public.webchat_chat_agents
for select
using (
  exists (
    select 1
    from public.workspace_members member
    where member.workspace_id = webchat_chat_agents.workspace_id
      and member.user_id = auth.uid()
  )
);

drop policy if exists "Workspace admins can manage Web Chat chat agents"
  on public.webchat_chat_agents;
create policy "Workspace admins can manage Web Chat chat agents"
on public.webchat_chat_agents
for all
using (
  exists (
    select 1
    from public.workspace_members member
    where member.workspace_id = webchat_chat_agents.workspace_id
      and member.user_id = auth.uid()
      and member.role in ('owner', 'admin')
  )
)
with check (
  exists (
    select 1
    from public.workspace_members member
    where member.workspace_id = webchat_chat_agents.workspace_id
      and member.user_id = auth.uid()
      and member.role in ('owner', 'admin')
  )
);

-- Save the parent AI deployment and all selected Chat Agent profiles in one
-- transaction. The client sends fixed keys, never database profile IDs.
create or replace function public.configure_webchat_chat_agents(
  _workspace_id uuid,
  _integration_id uuid,
  _agent_id uuid,
  _chat_agents jsonb,
  _business_hours jsonb,
  _handoff_keywords text[],
  _handoff_message text,
  _out_of_hours_message text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_keys text[];
begin
  if not exists (
    select 1
    from public.workspace_members member
    where member.workspace_id = _workspace_id
      and member.user_id = auth.uid()
      and member.role in ('owner', 'admin')
  ) then
    raise exception 'Only workspace owners and admins can configure channel deployments';
  end if;

  if not exists (
    select 1
    from public.integrations integration
    where integration.id = _integration_id
      and integration.workspace_id = _workspace_id
      and integration.provider = 'webchat'
      and integration.status = 'connected'
  ) then
    raise exception 'Connected Web Chat integration not found';
  end if;

  if not exists (
    select 1
    from public.ai_agents agent
    where agent.id = _agent_id
      and agent.workspace_id = _workspace_id
      and agent.is_active = true
  ) then
    raise exception 'Activate this AI agent before deploying it';
  end if;

  if exists (
    select 1
    from public.agent_deployments deployment
    where deployment.integration_id = _integration_id
      and deployment.is_enabled = true
      and deployment.agent_id <> _agent_id
  ) then
    raise exception 'This Web Chat is deployed to another AI agent';
  end if;

  if _chat_agents is null
     or jsonb_typeof(_chat_agents) is distinct from 'array'
     or jsonb_array_length(_chat_agents) < 1
     or jsonb_array_length(_chat_agents) > 3 then
    raise exception 'Select between one and three Chat Agents';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(_chat_agents) item
    where jsonb_typeof(item) is distinct from 'object'
       or coalesce(item->>'agent_key', '') not in ('support', 'customer', 'billing')
       or length(trim(coalesce(item->>'instructions', ''))) < 1
       or length(coalesce(item->>'instructions', '')) > 4000
  ) then
    raise exception 'Every selected Chat Agent requires valid instructions';
  end if;

  if (
    select count(*) <> count(distinct item->>'agent_key')
    from jsonb_array_elements(_chat_agents) item
  ) then
    raise exception 'Duplicate Chat Agent selection';
  end if;

  if length(trim(coalesce(_handoff_message, ''))) < 1
     or length(_handoff_message) > 500
     or length(trim(coalesce(_out_of_hours_message, ''))) < 1
     or length(_out_of_hours_message) > 500
     or cardinality(coalesce(_handoff_keywords, array[]::text[])) > 20
     or exists (
       select 1 from unnest(coalesce(_handoff_keywords, array[]::text[])) keyword
       where length(trim(keyword)) < 1 or length(keyword) > 60
     ) then
    raise exception 'Invalid Web Chat availability or handoff settings';
  end if;

  select array_agg(item->>'agent_key')
  into selected_keys
  from jsonb_array_elements(_chat_agents) item;

  insert into public.agent_deployments (
    workspace_id,
    integration_id,
    agent_id,
    is_enabled,
    business_hours,
    handoff_keywords,
    handoff_message,
    out_of_hours_message
  ) values (
    _workspace_id,
    _integration_id,
    _agent_id,
    true,
    coalesce(_business_hours, '{"always":true,"tz":"UTC"}'::jsonb),
    coalesce(_handoff_keywords, array[]::text[]),
    trim(_handoff_message),
    trim(_out_of_hours_message)
  )
  on conflict (integration_id) do update
  set workspace_id = excluded.workspace_id,
      agent_id = excluded.agent_id,
      is_enabled = true,
      business_hours = excluded.business_hours,
      handoff_keywords = excluded.handoff_keywords,
      handoff_message = excluded.handoff_message,
      out_of_hours_message = excluded.out_of_hours_message,
      updated_at = now();

  insert into public.webchat_chat_agents (
    workspace_id,
    integration_id,
    agent_id,
    agent_key,
    instructions,
    is_enabled
  )
  select
    _workspace_id,
    _integration_id,
    _agent_id,
    item->>'agent_key',
    trim(item->>'instructions'),
    true
  from jsonb_array_elements(_chat_agents) item
  on conflict (integration_id, agent_key) do update
  set workspace_id = excluded.workspace_id,
      agent_id = excluded.agent_id,
      instructions = excluded.instructions,
      is_enabled = true,
      updated_at = now();

  delete from public.webchat_chat_agents profile
  where profile.integration_id = _integration_id
    and profile.workspace_id = _workspace_id
    and not (profile.agent_key = any(selected_keys));
end;
$$;

-- Turning the switch off preserves Chat Agent selections/instructions.
create or replace function public.disable_webchat_chat_agents(
  _workspace_id uuid,
  _integration_id uuid,
  _agent_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.workspace_members member
    where member.workspace_id = _workspace_id
      and member.user_id = auth.uid()
      and member.role in ('owner', 'admin')
  ) then
    raise exception 'Only workspace owners and admins can configure channel deployments';
  end if;

  if not exists (
    select 1
    from public.agent_deployments deployment
    where deployment.integration_id = _integration_id
      and deployment.workspace_id = _workspace_id
      and deployment.agent_id = _agent_id
  ) then
    raise exception 'Web Chat deployment not found for this AI agent';
  end if;

  update public.agent_deployments
  set is_enabled = false,
      updated_at = now()
  where integration_id = _integration_id
    and workspace_id = _workspace_id
    and agent_id = _agent_id;

  update public.webchat_chat_agents
  set is_enabled = false,
      updated_at = now()
  where integration_id = _integration_id
    and workspace_id = _workspace_id
    and agent_id = _agent_id;
end;
$$;

revoke all
on function public.configure_webchat_chat_agents(
  uuid, uuid, uuid, jsonb, jsonb, text[], text, text
)
from public, anon;

grant execute
on function public.configure_webchat_chat_agents(
  uuid, uuid, uuid, jsonb, jsonb, text[], text, text
)
to authenticated;

revoke all
on function public.disable_webchat_chat_agents(uuid, uuid, uuid)
from public, anon;

grant execute
on function public.disable_webchat_chat_agents(uuid, uuid, uuid)
to authenticated;
