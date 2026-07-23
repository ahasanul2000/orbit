
-- =====================================================================
-- ENUMS
-- =====================================================================
create type public.app_role as enum ('owner', 'admin', 'member', 'viewer');
create type public.workspace_plan as enum ('free', 'starter', 'pro', 'enterprise');
create type public.deal_status as enum ('open', 'won', 'lost');
create type public.task_status as enum ('todo', 'in_progress', 'done');
create type public.task_priority as enum ('low', 'medium', 'high', 'urgent');
create type public.conversation_channel as enum ('email', 'whatsapp', 'messenger', 'instagram', 'sms', 'webchat');
create type public.conversation_status as enum ('open', 'pending', 'resolved', 'snoozed');
create type public.message_direction as enum ('inbound', 'outbound');
create type public.invite_status as enum ('pending', 'accepted', 'revoked');
create type public.notification_type as enum ('message', 'deal', 'task', 'system', 'mention');

-- =====================================================================
-- PROFILES
-- =====================================================================
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  phone text,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "profiles_self_select" on public.profiles for select to authenticated using (true);
create policy "profiles_self_update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles_self_insert" on public.profiles for insert to authenticated with check (id = auth.uid());

-- =====================================================================
-- WORKSPACES + MEMBERS
-- =====================================================================
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  logo_url text,
  plan public.workspace_plan not null default 'free',
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.workspaces to authenticated;
grant all on public.workspaces to service_role;
alter table public.workspaces enable row level security;

create table public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null default 'member',
  department text,
  created_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);
grant select, insert, update, delete on public.workspace_members to authenticated;
grant all on public.workspace_members to service_role;
alter table public.workspace_members enable row level security;

-- Security definer function to avoid recursive RLS
create or replace function public.is_workspace_member(_workspace_id uuid, _user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = _workspace_id and user_id = _user_id
  );
$$;

create or replace function public.workspace_role(_workspace_id uuid, _user_id uuid)
returns public.app_role language sql stable security definer set search_path = public as $$
  select role from public.workspace_members
  where workspace_id = _workspace_id and user_id = _user_id limit 1;
$$;

create policy "workspaces_member_select" on public.workspaces for select to authenticated
  using (public.is_workspace_member(id, auth.uid()));
create policy "workspaces_owner_update" on public.workspaces for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "workspaces_create_own" on public.workspaces for insert to authenticated
  with check (owner_id = auth.uid());
create policy "workspaces_owner_delete" on public.workspaces for delete to authenticated
  using (owner_id = auth.uid());

create policy "members_select_own_workspaces" on public.workspace_members for select to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()));
create policy "members_admin_manage" on public.workspace_members for all to authenticated
  using (public.workspace_role(workspace_id, auth.uid()) in ('owner','admin'))
  with check (public.workspace_role(workspace_id, auth.uid()) in ('owner','admin'));

-- =====================================================================
-- INVITATIONS
-- =====================================================================
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  role public.app_role not null default 'member',
  status public.invite_status not null default 'pending',
  invited_by uuid references auth.users(id) on delete set null,
  token text not null default encode(gen_random_bytes(24), 'hex'),
  expires_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.invitations to authenticated;
grant all on public.invitations to service_role;
alter table public.invitations enable row level security;
create policy "invitations_workspace_admin" on public.invitations for all to authenticated
  using (public.workspace_role(workspace_id, auth.uid()) in ('owner','admin'))
  with check (public.workspace_role(workspace_id, auth.uid()) in ('owner','admin'));

-- =====================================================================
-- Helper macro: standard workspace-scoped RLS
-- We'll inline the policies per-table for clarity.
-- =====================================================================

-- COMPANIES
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  domain text,
  industry text,
  size text,
  website text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.companies to authenticated;
grant all on public.companies to service_role;
alter table public.companies enable row level security;
create policy "companies_ws" on public.companies for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));

-- CONTACTS
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  company_id uuid references public.companies(id) on delete set null,
  full_name text not null,
  email text,
  phone text,
  avatar_url text,
  tags text[] not null default '{}',
  lead_score int not null default 0,
  notes text,
  custom_fields jsonb not null default '{}'::jsonb,
  owner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.contacts to authenticated;
grant all on public.contacts to service_role;
alter table public.contacts enable row level security;
create policy "contacts_ws" on public.contacts for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));

-- PIPELINES + STAGES
create table public.pipelines (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.pipeline_stages (
  id uuid primary key default gen_random_uuid(),
  pipeline_id uuid not null references public.pipelines(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  position int not null default 0,
  win_probability int not null default 0
);
grant select, insert, update, delete on public.pipelines, public.pipeline_stages to authenticated;
grant all on public.pipelines, public.pipeline_stages to service_role;
alter table public.pipelines enable row level security;
alter table public.pipeline_stages enable row level security;
create policy "pipelines_ws" on public.pipelines for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));
create policy "stages_ws" on public.pipeline_stages for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));

-- DEALS
create table public.deals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  pipeline_id uuid references public.pipelines(id) on delete set null,
  stage_id uuid references public.pipeline_stages(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  company_id uuid references public.companies(id) on delete set null,
  owner_id uuid references auth.users(id) on delete set null,
  title text not null,
  amount numeric(14,2) not null default 0,
  currency text not null default 'USD',
  status public.deal_status not null default 'open',
  expected_close_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.deals to authenticated;
grant all on public.deals to service_role;
alter table public.deals enable row level security;
create policy "deals_ws" on public.deals for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));

-- TASKS
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null,
  description text,
  status public.task_status not null default 'todo',
  priority public.task_priority not null default 'medium',
  due_date timestamptz,
  assignee_id uuid references auth.users(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  deal_id uuid references public.deals(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.tasks to authenticated;
grant all on public.tasks to service_role;
alter table public.tasks enable row level security;
create policy "tasks_ws" on public.tasks for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));

-- ACTIVITIES (timeline log)
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  entity_type text not null,
  entity_id uuid,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
grant select, insert on public.activities to authenticated;
grant all on public.activities to service_role;
alter table public.activities enable row level security;
create policy "activities_ws" on public.activities for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));

-- CONVERSATIONS + MESSAGES + SAVED REPLIES
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  channel public.conversation_channel not null default 'webchat',
  subject text,
  status public.conversation_status not null default 'open',
  assignee_id uuid references auth.users(id) on delete set null,
  tags text[] not null default '{}',
  last_message_at timestamptz not null default now(),
  unread_count int not null default 0,
  created_at timestamptz not null default now()
);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  direction public.message_direction not null,
  sender_id uuid references auth.users(id) on delete set null,
  body text not null,
  is_ai boolean not null default false,
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create table public.saved_replies (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  shortcut text not null,
  body text not null,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.conversations, public.messages, public.saved_replies to authenticated;
grant all on public.conversations, public.messages, public.saved_replies to service_role;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.saved_replies enable row level security;
create policy "conversations_ws" on public.conversations for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));
create policy "messages_ws" on public.messages for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));
create policy "saved_replies_ws" on public.saved_replies for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));

-- KNOWLEDGE + AI AGENTS
create table public.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null,
  kind text not null default 'document',
  url text,
  content text,
  status text not null default 'ready',
  created_at timestamptz not null default now()
);
create table public.ai_agents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  role text,
  model text not null default 'google/gemini-2.5-flash',
  temperature numeric(3,2) not null default 0.7,
  system_prompt text not null default 'You are a helpful assistant.',
  memory_enabled boolean not null default true,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.knowledge_sources, public.ai_agents to authenticated;
grant all on public.knowledge_sources, public.ai_agents to service_role;
alter table public.knowledge_sources enable row level security;
alter table public.ai_agents enable row level security;
create policy "knowledge_ws" on public.knowledge_sources for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));
create policy "agents_ws" on public.ai_agents for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));

-- AUTOMATIONS + CAMPAIGNS + PRODUCTS + ORDERS
create table public.automations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  description text,
  status text not null default 'draft',
  graph jsonb not null default '{"nodes":[],"edges":[]}'::jsonb,
  runs int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  channel text not null default 'email',
  status text not null default 'draft',
  audience_size int not null default 0,
  sent_count int not null default 0,
  open_rate numeric(5,2) not null default 0,
  click_rate numeric(5,2) not null default 0,
  scheduled_for timestamptz,
  created_at timestamptz not null default now()
);
create table public.products (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  sku text,
  price numeric(12,2) not null default 0,
  currency text not null default 'USD',
  stock int not null default 0,
  description text,
  created_at timestamptz not null default now()
);
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  contact_id uuid references public.contacts(id) on delete set null,
  order_number text not null,
  total numeric(12,2) not null default 0,
  currency text not null default 'USD',
  status text not null default 'pending',
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.automations, public.campaigns, public.products, public.orders to authenticated;
grant all on public.automations, public.campaigns, public.products, public.orders to service_role;
alter table public.automations enable row level security;
alter table public.campaigns enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
create policy "automations_ws" on public.automations for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));
create policy "campaigns_ws" on public.campaigns for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));
create policy "products_ws" on public.products for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));
create policy "orders_ws" on public.orders for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));

-- NOTIFICATIONS
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  type public.notification_type not null default 'system',
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "notifications_own" on public.notifications for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- API KEYS
create table public.api_keys (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  prefix text not null,
  last_used_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
grant select, insert, update, delete on public.api_keys to authenticated;
grant all on public.api_keys to service_role;
alter table public.api_keys enable row level security;
create policy "apikeys_admin" on public.api_keys for all to authenticated
  using (public.workspace_role(workspace_id, auth.uid()) in ('owner','admin'))
  with check (public.workspace_role(workspace_id, auth.uid()) in ('owner','admin'));

-- SUBSCRIPTIONS
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade unique,
  plan public.workspace_plan not null default 'free',
  status text not null default 'active',
  current_period_end timestamptz,
  seats int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.subscriptions to authenticated;
grant all on public.subscriptions to service_role;
alter table public.subscriptions enable row level security;
create policy "subs_ws" on public.subscriptions for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.workspace_role(workspace_id, auth.uid()) in ('owner','admin'));

-- AUDIT LOGS
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
grant select, insert on public.audit_logs to authenticated;
grant all on public.audit_logs to service_role;
alter table public.audit_logs enable row level security;
create policy "audit_ws" on public.audit_logs for all to authenticated
  using (public.is_workspace_member(workspace_id, auth.uid()))
  with check (public.is_workspace_member(workspace_id, auth.uid()));

-- =====================================================================
-- updated_at trigger
-- =====================================================================
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

create trigger t_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger t_workspaces_updated before update on public.workspaces for each row execute function public.set_updated_at();
create trigger t_companies_updated before update on public.companies for each row execute function public.set_updated_at();
create trigger t_contacts_updated before update on public.contacts for each row execute function public.set_updated_at();
create trigger t_deals_updated before update on public.deals for each row execute function public.set_updated_at();
create trigger t_tasks_updated before update on public.tasks for each row execute function public.set_updated_at();
create trigger t_automations_updated before update on public.automations for each row execute function public.set_updated_at();
create trigger t_subscriptions_updated before update on public.subscriptions for each row execute function public.set_updated_at();

-- =====================================================================
-- Signup: profile + default workspace + owner membership + default pipeline
-- =====================================================================
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ws_id uuid;
  ws_slug text;
  pipe_id uuid;
  display_name text;
begin
  display_name := coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1));

  insert into public.profiles (id, email, full_name, avatar_url)
  values (new.id, new.email, display_name, new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;

  ws_slug := lower(regexp_replace(split_part(new.email, '@', 1), '[^a-z0-9]+', '-', 'g'))
             || '-' || substr(replace(new.id::text, '-', ''), 1, 6);

  insert into public.workspaces (name, slug, owner_id, plan)
  values (display_name || '''s Workspace', ws_slug, new.id, 'free')
  returning id into ws_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (ws_id, new.id, 'owner');

  insert into public.subscriptions (workspace_id, plan, status)
  values (ws_id, 'free', 'active');

  insert into public.pipelines (workspace_id, name, is_default)
  values (ws_id, 'Sales Pipeline', true) returning id into pipe_id;

  insert into public.pipeline_stages (pipeline_id, workspace_id, name, position, win_probability) values
    (pipe_id, ws_id, 'New', 0, 10),
    (pipe_id, ws_id, 'Qualified', 1, 25),
    (pipe_id, ws_id, 'Proposal', 2, 50),
    (pipe_id, ws_id, 'Negotiation', 3, 75),
    (pipe_id, ws_id, 'Won', 4, 100);

  insert into public.saved_replies (workspace_id, shortcut, body) values
    (ws_id, '/greet', 'Hi there! Thanks for reaching out to us. How can I help you today?'),
    (ws_id, '/pricing', 'You can find our current pricing on the Billing page. Happy to walk you through the best plan for your team.'),
    (ws_id, '/thanks', 'Thanks so much — really appreciate you taking the time. Let me know if anything else comes up!');

  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
