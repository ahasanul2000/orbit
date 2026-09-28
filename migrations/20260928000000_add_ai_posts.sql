-- [AI-POSTS · Ahasanul] AI Posts: social posts drafted with AI, approved by a
-- person, then published to a Facebook Page and/or Instagram at a set time.
--
-- Additive only: three new tables, nothing existing is altered. Access is
-- checked in the server functions (workspace membership), so these tables
-- carry no RLS policies — run this as the role the app connects with so that
-- role owns them.

-- Facebook Pages (and their linked Instagram accounts) a workspace has allowed
-- Orbit to publish to. Kept apart from public.integrations on purpose: posting
-- needs its own Meta permissions, and the inbox connection must not change
-- when posting is enabled or removed.
create table if not exists public.ai_post_accounts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  page_id text not null,
  page_name text,
  page_access_token text not null,
  ig_business_id text,
  ig_username text,
  connected_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, page_id)
);

create index if not exists ai_post_accounts_workspace_idx
  on public.ai_post_accounts (workspace_id);

-- One post in the queue. A post is only published once a person approves it
-- (status 'scheduled'); drafts are never touched by the scheduler.
create table if not exists public.ai_posts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  account_id uuid references public.ai_post_accounts(id) on delete set null,
  caption text not null default '',
  image_url text,
  image_prompt text,
  platforms text[] not null default array['facebook']::text[],
  scheduled_at timestamptz,
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'publishing', 'posted', 'failed')),
  -- Per platform: { "facebook": { "ok": true, "id": "...", "url": "..." },
  --                 "instagram": { "ok": false, "error": "..." } }
  results jsonb not null default '{}'::jsonb,
  error text,
  created_by uuid,
  approved_by uuid,
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_posts_platforms_valid
    check (platforms <@ array['facebook', 'instagram']::text[] and cardinality(platforms) > 0)
);

create index if not exists ai_posts_workspace_idx
  on public.ai_posts (workspace_id, created_at desc);

-- What the scheduler scans every minute.
create index if not exists ai_posts_due_idx
  on public.ai_posts (scheduled_at)
  where status = 'scheduled';

-- The chat that produces drafts. One thread per "New chat"; the latest
-- thread is reopened when the page loads so a refresh loses nothing.
create table if not exists public.ai_post_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null,
  thread_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null default '',
  -- A photo the user attached to their message.
  image_url text,
  -- The post the assistant proposed: caption, image, time, platforms.
  draft jsonb,
  -- Set once the draft has been added to the queue, so the button can say so.
  post_id uuid references public.ai_posts(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists ai_post_messages_thread_idx
  on public.ai_post_messages (workspace_id, user_id, thread_id, created_at);
