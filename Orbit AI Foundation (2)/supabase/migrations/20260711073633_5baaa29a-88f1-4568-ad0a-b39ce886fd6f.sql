-- 1. Sender identities per workspace
CREATE TABLE public.workspace_email_senders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  from_name TEXT NOT NULL,
  from_email TEXT NOT NULL,
  reply_to TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending', -- pending | verified | failed
  provider_identity_id TEXT,
  is_default BOOLEAN NOT NULL DEFAULT false,
  last_verified_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, from_email)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_email_senders TO authenticated;
GRANT ALL ON public.workspace_email_senders TO service_role;

ALTER TABLE public.workspace_email_senders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members can view senders"
  ON public.workspace_email_senders FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "admins manage senders"
  ON public.workspace_email_senders FOR ALL TO authenticated
  USING (public.workspace_role(workspace_id, auth.uid()) IN ('owner','admin'))
  WITH CHECK (public.workspace_role(workspace_id, auth.uid()) IN ('owner','admin'));

CREATE INDEX idx_ws_senders_workspace ON public.workspace_email_senders(workspace_id);

CREATE TRIGGER trg_ws_senders_updated
  BEFORE UPDATE ON public.workspace_email_senders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


-- 2. Suppression list per workspace
CREATE TABLE public.email_suppressions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'unsubscribed', -- bounced | complained | unsubscribed | manual
  source TEXT, -- campaign_id, webhook, manual, etc
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, email)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_suppressions TO authenticated;
GRANT ALL ON public.email_suppressions TO service_role;

ALTER TABLE public.email_suppressions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members view suppressions"
  ON public.email_suppressions FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "admins manage suppressions"
  ON public.email_suppressions FOR ALL TO authenticated
  USING (public.workspace_role(workspace_id, auth.uid()) IN ('owner','admin'))
  WITH CHECK (public.workspace_role(workspace_id, auth.uid()) IN ('owner','admin'));

CREATE INDEX idx_suppressions_workspace_email ON public.email_suppressions(workspace_id, email);

CREATE TRIGGER trg_suppressions_updated
  BEFORE UPDATE ON public.email_suppressions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();