CREATE TABLE public.meta_webhook_debug_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  provider TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  has_signature BOOLEAN,
  signature_ok BOOLEAN,
  integration_found BOOLEAN,
  external_account_id TEXT,
  event_count INTEGER,
  processed_count INTEGER,
  raw_body TEXT,
  note TEXT,
  error TEXT
);
GRANT SELECT ON public.meta_webhook_debug_log TO authenticated;
GRANT ALL ON public.meta_webhook_debug_log TO service_role;
ALTER TABLE public.meta_webhook_debug_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "platform_admin_read_debug_log" ON public.meta_webhook_debug_log FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = auth.uid()));
CREATE INDEX idx_meta_debug_log_received ON public.meta_webhook_debug_log(received_at DESC);