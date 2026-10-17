-- [BYOK · Ahasanul] Bring your own AI key: a workspace on the Subscription
-- mode can answer with its own provider keys instead of Orbit's.
--
-- Additive only: two new tables, nothing existing is altered. Until a
-- workspace adds a key and picks "My API keys", nothing changes for it.
-- Access is checked in the server functions (workspace owners and admins), so
-- these tables carry no RLS policies — run this as the role the app connects
-- with so that role owns them.

-- One key per workspace and provider. The key itself is encrypted
-- (AES-256-GCM) with a secret that lives in the server's environment, never in
-- the database; only the last four characters are kept readable.
create table if not exists public.workspace_ai_keys (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  -- gemini, openai, anthropic, deepseek, qwen, openrouter
  provider text not null,
  key_ciphertext text not null,
  key_last4 text not null,
  -- Optional, for providers with regional endpoints (Qwen).
  base_url text,
  is_enabled boolean not null default true,
  -- ok, rejected, unknown — from the last Test.
  status text not null default 'unknown',
  last_error text,
  last_checked_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, provider)
);

-- Which AI a workspace answers with when both are open to it: its own keys
-- (Subscription mode) or Orbit AI (a plan). No row means Orbit AI.
create table if not exists public.workspace_ai_settings (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  ai_source text not null default 'orbit' check (ai_source in ('own', 'orbit')),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
