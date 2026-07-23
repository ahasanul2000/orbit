
-- Inbound webhook endpoints (one URL per automation, multiple allowed)
CREATE TABLE IF NOT EXISTS public.automation_webhooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  automation_id uuid NOT NULL REFERENCES public.automations(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE,
  secret text NOT NULL,
  label text,
  is_active boolean NOT NULL DEFAULT true,
  last_triggered_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.automation_webhooks TO authenticated;
GRANT ALL ON public.automation_webhooks TO service_role;

ALTER TABLE public.automation_webhooks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "automation_webhooks_ws" ON public.automation_webhooks;
CREATE POLICY "automation_webhooks_ws" ON public.automation_webhooks
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE INDEX IF NOT EXISTS automation_webhooks_automation_idx
  ON public.automation_webhooks (automation_id);

DROP TRIGGER IF EXISTS t_automation_webhooks_updated ON public.automation_webhooks;
CREATE TRIGGER t_automation_webhooks_updated BEFORE UPDATE ON public.automation_webhooks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Delivery log (inbound receipts and outbound sends)
CREATE TABLE IF NOT EXISTS public.webhook_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  automation_id uuid REFERENCES public.automations(id) ON DELETE SET NULL,
  webhook_id uuid REFERENCES public.automation_webhooks(id) ON DELETE SET NULL,
  direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
  target_url text,
  status text NOT NULL,
  status_code integer,
  signature_valid boolean,
  duration_ms integer NOT NULL DEFAULT 0,
  request_preview text,
  response_preview text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.webhook_deliveries TO authenticated;
GRANT ALL ON public.webhook_deliveries TO service_role;

ALTER TABLE public.webhook_deliveries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "webhook_deliveries_ws" ON public.webhook_deliveries;
CREATE POLICY "webhook_deliveries_ws" ON public.webhook_deliveries
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE INDEX IF NOT EXISTS webhook_deliveries_ws_created_idx
  ON public.webhook_deliveries (workspace_id, created_at DESC);
CREATE INDEX IF NOT EXISTS webhook_deliveries_automation_idx
  ON public.webhook_deliveries (automation_id, created_at DESC);
