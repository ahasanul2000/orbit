-- Migration: Add social posts, comments, and comment automation settings for Facebook & Instagram

CREATE TABLE IF NOT EXISTS public.social_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  integration_id uuid NOT NULL REFERENCES public.integrations(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('facebook', 'instagram')),
  external_post_id text NOT NULL,
  caption text,
  media_url text,
  media_type text DEFAULT 'image',
  permalink text,
  comments_count integer NOT NULL DEFAULT 0,
  posted_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT social_posts_external_uidx UNIQUE (integration_id, external_post_id)
);

CREATE INDEX IF NOT EXISTS social_posts_workspace_idx ON public.social_posts(workspace_id, posted_at DESC);
CREATE INDEX IF NOT EXISTS social_posts_integration_idx ON public.social_posts(integration_id);

CREATE TABLE IF NOT EXISTS public.social_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  integration_id uuid NOT NULL REFERENCES public.integrations(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('facebook', 'instagram')),
  external_comment_id text NOT NULL,
  parent_external_id text,
  sender_id text NOT NULL,
  sender_name text NOT NULL DEFAULT 'User',
  sender_avatar text,
  message text NOT NULL,
  is_from_page boolean NOT NULL DEFAULT false,
  is_hidden boolean NOT NULL DEFAULT false,
  is_deleted boolean NOT NULL DEFAULT false,
  ai_replied boolean NOT NULL DEFAULT false,
  ai_reply_text text,
  private_reply_sent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT social_comments_external_uidx UNIQUE (integration_id, external_comment_id)
);

CREATE INDEX IF NOT EXISTS social_comments_post_idx ON public.social_comments(post_id, created_at ASC);
CREATE INDEX IF NOT EXISTS social_comments_parent_idx ON public.social_comments(parent_external_id);
CREATE INDEX IF NOT EXISTS social_comments_integration_idx ON public.social_comments(integration_id);

CREATE TABLE IF NOT EXISTS public.comment_automation_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  integration_id uuid NOT NULL REFERENCES public.integrations(id) ON DELETE CASCADE,
  is_enabled boolean NOT NULL DEFAULT false,
  mode text NOT NULL DEFAULT 'public_thread' CHECK (mode IN ('public_thread', 'private_dm')),
  model text,
  agent_id uuid REFERENCES public.ai_agents(id) ON DELETE SET NULL,
  custom_instructions text NOT NULL DEFAULT '',
  public_dm_notice text NOT NULL DEFAULT 'Thank you for your comment! We have sent you a private message in your inbox, please check it out 😊',
  send_public_dm_notice boolean NOT NULL DEFAULT true,
  delay_seconds integer NOT NULL DEFAULT 5,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT comment_settings_integration_uidx UNIQUE (integration_id)
);

CREATE INDEX IF NOT EXISTS comment_settings_workspace_idx ON public.comment_automation_settings(workspace_id);
