ALTER TABLE public.email_settings
  ADD COLUMN IF NOT EXISTS dmarc_ok boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS dkim_selector text;