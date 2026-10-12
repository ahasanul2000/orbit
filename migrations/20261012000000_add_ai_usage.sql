-- [ACCOUNTING · Ahasanul] AI usage: one row per AI reply, with the model that
-- actually answered, its tokens and what it cost, so each user can be billed
-- for exactly what they used.
--
-- Who pays for a row:
--   * user_id when a person ran it (AI Posts, the agent playground);
--   * otherwise the owner of the connection it answered on (integration_id):
--     the user set in ai_usage_owners, else the user who connected the Page
--     (integrations.metadata.connected_by, saved on connect from now on).
--
-- Additive only: two new tables, nothing existing is altered. Access is
-- checked in the server functions (platform admins only), so these tables
-- carry no RLS policies — run this as the role the app connects with so that
-- role owns them.

create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  workspace_id uuid references public.workspaces(id) on delete set null,
  -- The person who ran it, when one did.
  user_id uuid,
  -- The Page or channel an automatic reply went out on (public.integrations).
  integration_id uuid references public.integrations(id) on delete set null,
  -- agent_reply, comment_reply, agent_test, ai_post_text, ai_post_image, other
  feature text not null default 'other',
  -- The model that answered, as OpenRouter names it (vendor/model), or
  -- ollama/<name> for the free self-hosted model.
  model text not null,
  -- openrouter, direct (the provider's own key) or local.
  route text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  -- In US dollars. Null when the price couldn't be worked out.
  cost_usd numeric(14, 8),
  -- openrouter (OpenRouter's own figure), price_list (tokens × OpenRouter's
  -- listed price), free (self-hosted) or unknown.
  cost_source text not null default 'unknown'
);

create index if not exists ai_usage_created_idx on public.ai_usage (created_at);
create index if not exists ai_usage_user_idx on public.ai_usage (user_id, created_at);
create index if not exists ai_usage_integration_idx on public.ai_usage (integration_id, created_at);

-- Who pays for a connection's automatic replies, set by a platform admin.
-- Overrides the user who connected it; needed for Pages connected before
-- connected_by was recorded.
create table if not exists public.ai_usage_owners (
  integration_id uuid primary key references public.integrations(id) on delete cascade,
  user_id uuid not null,
  updated_at timestamptz not null default now()
);
