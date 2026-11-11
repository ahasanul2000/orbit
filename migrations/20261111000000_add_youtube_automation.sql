-- Migration: Add YouTube Channels, Common Replies, and Comment Logs for YouTube Automation
-- File: migrations/20261111000000_add_youtube_automation.sql

-- 1. Connected YouTube Channels
CREATE TABLE IF NOT EXISTS public.youtube_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  channel_id text NOT NULL,
  title text NOT NULL,
  custom_url text,
  thumbnail_url text,
  subscriber_count bigint NOT NULL DEFAULT 0,
  video_count integer NOT NULL DEFAULT 0,
  access_token text NOT NULL,
  refresh_token text,
  token_expires_at timestamptz,
  channel_type text NOT NULL DEFAULT 'customer_support' CHECK (channel_type IN ('customer_support', 'tech_review', 'vlog_creator', 'educational', 'sales', 'custom')),
  ai_instructions text NOT NULL DEFAULT '',
  auto_reply_enabled boolean NOT NULL DEFAULT true,
  auto_like_enabled boolean NOT NULL DEFAULT true,
  reply_mode text NOT NULL DEFAULT 'hybrid' CHECK (reply_mode IN ('hybrid', 'ai_only', 'common_only')),
  delay_seconds integer NOT NULL DEFAULT 10,
  status text NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'error')),
  last_sync_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT youtube_channels_workspace_channel_uidx UNIQUE (workspace_id, channel_id)
);

CREATE INDEX IF NOT EXISTS youtube_channels_workspace_idx ON public.youtube_channels(workspace_id);
CREATE INDEX IF NOT EXISTS youtube_channels_channel_id_idx ON public.youtube_channels(channel_id);

-- 2. YouTube Common Replies (Canned / Keyword-based answers)
CREATE TABLE IF NOT EXISTS public.youtube_common_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  channel_id uuid REFERENCES public.youtube_channels(id) ON DELETE CASCADE, -- NULL means applies to all channels in workspace
  title text NOT NULL,
  keywords text[] NOT NULL DEFAULT '{}',
  reply_text text NOT NULL,
  match_mode text NOT NULL DEFAULT 'short_message' CHECK (match_mode IN ('short_message', 'anywhere')),
  is_enabled boolean NOT NULL DEFAULT true,
  is_system_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS youtube_common_replies_workspace_idx ON public.youtube_common_replies(workspace_id);
CREATE INDEX IF NOT EXISTS youtube_common_replies_channel_idx ON public.youtube_common_replies(channel_id);

-- 3. YouTube Comment Logs (Feed and History)
CREATE TABLE IF NOT EXISTS public.youtube_comment_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  channel_id uuid NOT NULL REFERENCES public.youtube_channels(id) ON DELETE CASCADE,
  video_id text,
  video_title text,
  video_thumbnail text,
  comment_id text NOT NULL,
  parent_comment_id text, -- NULL if top-level comment
  author_name text NOT NULL DEFAULT 'Viewer',
  author_avatar text,
  author_channel_url text,
  comment_text text NOT NULL,
  reply_text text,
  reply_id text,
  reply_type text NOT NULL DEFAULT 'none' CHECK (reply_type IN ('ai', 'common_reply', 'manual', 'none')),
  reply_status text NOT NULL DEFAULT 'pending' CHECK (reply_status IN ('pending', 'replied', 'failed', 'skipped')),
  error_message text,
  comment_published_at timestamptz NOT NULL DEFAULT now(),
  replied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT youtube_comment_logs_channel_comment_uidx UNIQUE (channel_id, comment_id)
);

CREATE INDEX IF NOT EXISTS youtube_comment_logs_workspace_idx ON public.youtube_comment_logs(workspace_id, comment_published_at DESC);
CREATE INDEX IF NOT EXISTS youtube_comment_logs_channel_idx ON public.youtube_comment_logs(channel_id);
CREATE INDEX IF NOT EXISTS youtube_comment_logs_video_idx ON public.youtube_comment_logs(video_id);

