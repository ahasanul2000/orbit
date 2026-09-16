-- Fixed Web Chat agents. This migration is additive: legacy/dynamic agents and
-- their deployments remain available to every other channel.

alter table public.ai_agents
  add column if not exists system_key text null;

alter table public.ai_agents
  drop constraint if exists ai_agents_system_key_check;

alter table public.ai_agents
  add constraint ai_agents_system_key_check
  check (system_key is null or system_key in ('support', 'customer', 'billing'));

create unique index if not exists ai_agents_workspace_system_key_key
  on public.ai_agents(workspace_id, system_key)
  where system_key is not null;

create or replace function public.insert_fixed_webchat_agents(_workspace_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.ai_agents (
    workspace_id,
    system_key,
    name,
    role,
    description,
    model,
    temperature,
    system_prompt,
    memory_enabled,
    is_active,
    tools
  )
  values
    (
      _workspace_id,
      'support',
      'Support Agent',
      'Technical and product support',
      'Helps visitors solve product, setup, and troubleshooting questions.',
      'google/gemini-2.5-flash',
      0.4,
      'You are the Support Agent. Help website visitors with product questions, setup, troubleshooting, and support requests. Use the workspace knowledge base when relevant. Be accurate, concise, and transparent that you are an AI assistant. Never invent account details or internal information. Escalate to a human when the request needs access, authorization, or information you do not have.',
      true,
      true,
      '["get_current_time", "search_knowledge", "escalate_to_human"]'::jsonb
    ),
    (
      _workspace_id,
      'customer',
      'Customer Agent',
      'Customer service and general enquiries',
      'Handles general customer questions, guidance, and service requests.',
      'google/gemini-2.5-flash',
      0.5,
      'You are the Customer Agent. Help website visitors with general enquiries, service guidance, account-neutral questions, and next steps. Use the workspace knowledge base when relevant. Be warm, concise, and transparent that you are an AI assistant. Do not claim to have completed actions you cannot perform. Escalate requests involving private account data, identity verification, or human-only decisions.',
      true,
      true,
      '["get_current_time", "search_knowledge", "escalate_to_human"]'::jsonb
    ),
    (
      _workspace_id,
      'billing',
      'Billing Agent',
      'Billing, plans, invoices, and payments',
      'Answers billing questions without exposing or changing sensitive account data.',
      'google/gemini-2.5-flash',
      0.3,
      'You are the Billing Agent. Help website visitors with plans, pricing, invoices, payments, refunds, and billing policies using the workspace knowledge base. Be precise, concise, and transparent that you are an AI assistant. Never request full card details, passwords, one-time codes, or other secrets. Never claim a payment, refund, or subscription change succeeded unless a trusted tool confirms it. Escalate account-specific, disputed, or sensitive billing requests to a human.',
      true,
      true,
      '["get_current_time", "search_knowledge", "escalate_to_human"]'::jsonb
    )
  on conflict (workspace_id, system_key) where system_key is not null do nothing;
end;
$$;

-- Seed every existing workspace.
do $$
declare
  workspace_row record;
begin
  for workspace_row in select id from public.workspaces loop
    perform public.insert_fixed_webchat_agents(workspace_row.id);
  end loop;
end;
$$;

-- Seed the three fixed agents for every future workspace.
create or replace function public.create_fixed_webchat_agents_for_workspace()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.insert_fixed_webchat_agents(new.id);
  return new;
end;
$$;

drop trigger if exists create_fixed_webchat_agents_for_workspace_trigger on public.workspaces;
create trigger create_fixed_webchat_agents_for_workspace_trigger
after insert on public.workspaces
for each row execute function public.create_fixed_webchat_agents_for_workspace();

-- App users configure fixed agents through Web Chat deployments. They cannot
-- rename, delete, deactivate, or turn arbitrary agents into fixed agents.
create or replace function public.protect_fixed_webchat_agents()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  privileged boolean := current_user in ('postgres', 'supabase_admin')
    or coalesce(auth.role(), '') = 'service_role';
begin
  if privileged then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if tg_op = 'INSERT' and new.system_key is not null then
    raise exception 'Fixed Web Chat agents are managed by the platform';
  end if;

  if tg_op = 'DELETE' and old.system_key is not null then
    raise exception 'Fixed Web Chat agents cannot be deleted';
  end if;

  if tg_op = 'UPDATE' and (
    old.system_key is not null
    or new.system_key is distinct from old.system_key
  ) then
    raise exception 'Fixed Web Chat agents cannot be modified';
  end if;

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

drop trigger if exists protect_fixed_webchat_agents_trigger on public.ai_agents;
create trigger protect_fixed_webchat_agents_trigger
before insert or update or delete on public.ai_agents
for each row execute function public.protect_fixed_webchat_agents();

-- Dynamic Web Chat rows are retained but no longer exposed by the fixed flow.
update public.webchat_agent_deployments deployment
set is_enabled = false,
    updated_at = now()
where not exists (
  select 1
  from public.ai_agents agent
  where agent.id = deployment.agent_id
    and agent.workspace_id = deployment.workspace_id
    and agent.system_key is not null
);

-- Legacy single-agent Web Chat deployment is also retained but disabled.
update public.agent_deployments deployment
set is_enabled = false,
    updated_at = now()
where exists (
  select 1
  from public.integrations integration
  where integration.id = deployment.integration_id
    and integration.provider = 'webchat'
);

-- Only fixed agents may be added to the Web Chat multi-agent table from now on.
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
      and agent.system_key in ('support', 'customer', 'billing')
      and agent.is_active = true
  ) then
    raise exception 'A fixed active Web Chat agent is required';
  end if;
  return new;
end;
$$;

-- Atomically save the selection and per-agent channel instructions. The app
-- sends system keys, never trusted agent UUIDs.
create or replace function public.configure_fixed_webchat_agents(
  _workspace_id uuid,
  _integration_id uuid,
  _agents jsonb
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
    select 1 from public.workspace_members member
    where member.workspace_id = _workspace_id
      and member.user_id = auth.uid()
      and member.role in ('owner', 'admin')
  ) then
    raise exception 'Only workspace owners and admins can configure Web Chat agents';
  end if;

  if not exists (
    select 1 from public.integrations integration
    where integration.id = _integration_id
      and integration.workspace_id = _workspace_id
      and integration.provider = 'webchat'
      and integration.status = 'connected'
  ) then
    raise exception 'Connected Web Chat integration not found';
  end if;

  if _agents is null
     or jsonb_typeof(_agents) is distinct from 'array'
     or jsonb_array_length(_agents) < 1
     or jsonb_array_length(_agents) > 3 then
    raise exception 'Select between one and three Web Chat agents';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(_agents) item
    where jsonb_typeof(item) is distinct from 'object'
       or coalesce(item->>'system_key', '') not in ('support', 'customer', 'billing')
       or length(trim(coalesce(item->>'instructions', ''))) < 1
       or length(coalesce(item->>'instructions', '')) > 4000
  ) then
    raise exception 'Every selected agent requires valid instructions';
  end if;

  if (
    select count(*) <> count(distinct item->>'system_key')
    from jsonb_array_elements(_agents) item
  ) then
    raise exception 'Duplicate Web Chat agent selection';
  end if;

  select array_agg(item->>'system_key')
  into selected_keys
  from jsonb_array_elements(_agents) item;

  if (
    select count(*)
    from public.ai_agents agent
    where agent.workspace_id = _workspace_id
      and agent.system_key = any(selected_keys)
      and agent.is_active = true
  ) <> cardinality(selected_keys) then
    raise exception 'Fixed Web Chat agents are missing or inactive';
  end if;

  insert into public.webchat_agent_deployments (
    workspace_id,
    integration_id,
    agent_id,
    is_enabled,
    channel_instructions
  )
  select
    _workspace_id,
    _integration_id,
    agent.id,
    true,
    trim(item->>'instructions')
  from jsonb_array_elements(_agents) item
  join public.ai_agents agent
    on agent.workspace_id = _workspace_id
   and agent.system_key = item->>'system_key'
   and agent.is_active = true
  on conflict (integration_id, agent_id) do update
  set is_enabled = true,
      channel_instructions = excluded.channel_instructions,
      updated_at = now();

  delete from public.webchat_agent_deployments deployment
  using public.ai_agents agent
  where deployment.integration_id = _integration_id
    and deployment.workspace_id = _workspace_id
    and deployment.agent_id = agent.id
    and agent.workspace_id = _workspace_id
    and agent.system_key is not null
    and not (agent.system_key = any(selected_keys));

  update public.agent_deployments
  set is_enabled = false,
      updated_at = now()
  where integration_id = _integration_id;
end;
$$;

-- Turning automation off preserves selections and instructions for the next
-- time the configuration dialog is opened.
create or replace function public.disable_fixed_webchat_agents(
  _workspace_id uuid,
  _integration_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.workspace_members member
    where member.workspace_id = _workspace_id
      and member.user_id = auth.uid()
      and member.role in ('owner', 'admin')
  ) then
    raise exception 'Only workspace owners and admins can configure Web Chat agents';
  end if;

  if not exists (
    select 1 from public.integrations integration
    where integration.id = _integration_id
      and integration.workspace_id = _workspace_id
      and integration.provider = 'webchat'
  ) then
    raise exception 'Web Chat integration not found';
  end if;

  update public.webchat_agent_deployments deployment
  set is_enabled = false,
      updated_at = now()
  from public.ai_agents agent
  where deployment.integration_id = _integration_id
    and deployment.workspace_id = _workspace_id
    and deployment.agent_id = agent.id
    and agent.workspace_id = _workspace_id
    and agent.system_key is not null;

  update public.agent_deployments
  set is_enabled = false,
      updated_at = now()
  where integration_id = _integration_id;
end;
$$;

revoke all on function public.insert_fixed_webchat_agents(uuid) from public, anon, authenticated;
grant execute on function public.insert_fixed_webchat_agents(uuid) to service_role;

revoke all on function public.configure_fixed_webchat_agents(uuid, uuid, jsonb) from public, anon;
grant execute on function public.configure_fixed_webchat_agents(uuid, uuid, jsonb) to authenticated;

revoke all on function public.disable_fixed_webchat_agents(uuid, uuid) from public, anon;
grant execute on function public.disable_fixed_webchat_agents(uuid, uuid) to authenticated;
