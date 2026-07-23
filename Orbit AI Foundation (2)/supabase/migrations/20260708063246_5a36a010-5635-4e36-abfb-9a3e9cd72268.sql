
ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS subject TEXT,
  ADD COLUMN IF NOT EXISTS preview_text TEXT,
  ADD COLUMN IF NOT EXISTS body_html TEXT,
  ADD COLUMN IF NOT EXISTS body_text TEXT,
  ADD COLUMN IF NOT EXISTS from_name TEXT,
  ADD COLUMN IF NOT EXISTS from_email TEXT,
  ADD COLUMN IF NOT EXISTS reply_to TEXT,
  ADD COLUMN IF NOT EXISTS segment JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS template_id UUID,
  ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delivered_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS opened_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS clicked_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS failed_count INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_campaigns_workspace_created ON public.campaigns(workspace_id, created_at DESC);

ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "workspace members view campaigns" ON public.campaigns;
CREATE POLICY "workspace members view campaigns" ON public.campaigns
FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id, auth.uid()));
DROP POLICY IF EXISTS "admins manage campaigns" ON public.campaigns;
CREATE POLICY "admins manage campaigns" ON public.campaigns
FOR ALL TO authenticated
USING (public.workspace_role(workspace_id, auth.uid()) IN ('owner','admin'))
WITH CHECK (public.workspace_role(workspace_id, auth.uid()) IN ('owner','admin'));

DROP TRIGGER IF EXISTS trg_campaigns_updated_at ON public.campaigns;
CREATE TRIGGER trg_campaigns_updated_at
BEFORE UPDATE ON public.campaigns
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.campaign_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  channel TEXT NOT NULL DEFAULT 'email',
  subject TEXT,
  preview_text TEXT,
  body_html TEXT,
  body_text TEXT,
  thumbnail_gradient TEXT DEFAULT 'from-primary/20 to-primary/5',
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.campaign_templates TO authenticated;
GRANT ALL ON public.campaign_templates TO service_role;
ALTER TABLE public.campaign_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "workspace members view templates" ON public.campaign_templates
FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "admins manage templates" ON public.campaign_templates
FOR ALL TO authenticated
USING (public.workspace_role(workspace_id, auth.uid()) IN ('owner','admin'))
WITH CHECK (public.workspace_role(workspace_id, auth.uid()) IN ('owner','admin'));

CREATE INDEX IF NOT EXISTS idx_templates_workspace ON public.campaign_templates(workspace_id, created_at DESC);
CREATE TRIGGER trg_templates_updated_at
BEFORE UPDATE ON public.campaign_templates
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.campaign_recipients (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
  recipient_email TEXT,
  recipient_phone TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  error TEXT,
  provider_message_id TEXT,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  opened_at TIMESTAMPTZ,
  clicked_at TIMESTAMPTZ,
  bounced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.campaign_recipients TO authenticated;
GRANT ALL ON public.campaign_recipients TO service_role;
ALTER TABLE public.campaign_recipients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "workspace members view recipients" ON public.campaign_recipients
FOR SELECT TO authenticated USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE INDEX IF NOT EXISTS idx_recipients_campaign ON public.campaign_recipients(campaign_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_recipients_contact ON public.campaign_recipients(contact_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_recipients_campaign_contact ON public.campaign_recipients(campaign_id, contact_id) WHERE contact_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.match_contacts_for_segment(
  _workspace_id UUID,
  _segment JSONB
)
RETURNS TABLE(id UUID, email TEXT, phone TEXT, full_name TEXT)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _tags TEXT[];
  _min_score INT;
  _has_email BOOLEAN;
  _has_phone BOOLEAN;
BEGIN
  IF NOT public.is_workspace_member(_workspace_id, auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  _tags := COALESCE(ARRAY(SELECT jsonb_array_elements_text(_segment->'tags')), '{}');
  _min_score := COALESCE((_segment->>'min_score')::INT, 0);
  _has_email := COALESCE((_segment->>'has_email')::BOOLEAN, false);
  _has_phone := COALESCE((_segment->>'has_phone')::BOOLEAN, false);

  RETURN QUERY
  SELECT c.id, c.email, c.phone, c.full_name
  FROM public.contacts c
  WHERE c.workspace_id = _workspace_id
    AND (array_length(_tags, 1) IS NULL OR c.tags && _tags)
    AND COALESCE(c.lead_score, 0) >= _min_score
    AND (NOT _has_email OR (c.email IS NOT NULL AND c.email <> ''))
    AND (NOT _has_phone OR (c.phone IS NOT NULL AND c.phone <> ''));
END;
$$;

REVOKE ALL ON FUNCTION public.match_contacts_for_segment(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.match_contacts_for_segment(UUID, JSONB) TO authenticated;
