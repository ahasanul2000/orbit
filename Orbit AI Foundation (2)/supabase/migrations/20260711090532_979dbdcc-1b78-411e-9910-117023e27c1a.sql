
-- Retry / DLQ tracking for recipients
ALTER TABLE public.campaign_recipients
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS dlq_at timestamptz;

ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS provider_used text;

-- Per-workspace provider override on senders (nullable = use platform primary)
ALTER TABLE public.workspace_email_senders
  ADD COLUMN IF NOT EXISTS provider text;

CREATE INDEX IF NOT EXISTS idx_campaigns_scheduled
  ON public.campaigns (scheduled_for)
  WHERE status = 'scheduled';

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
