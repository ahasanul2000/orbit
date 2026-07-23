
CREATE TABLE public.assignment_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  priority int NOT NULL DEFAULT 100,
  is_enabled boolean NOT NULL DEFAULT true,
  match_all boolean NOT NULL DEFAULT false,
  keywords text[] NOT NULL DEFAULT '{}',
  contact_tags text[] NOT NULL DEFAULT '{}',
  business_unit text,
  channels text[] NOT NULL DEFAULT '{}',
  assignee_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  queue_tag text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignment_rules TO authenticated;
GRANT ALL ON public.assignment_rules TO service_role;

ALTER TABLE public.assignment_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "assignment_rules_ws" ON public.assignment_rules
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE INDEX assignment_rules_ws_priority_idx
  ON public.assignment_rules (workspace_id, is_enabled, priority);

CREATE TRIGGER assignment_rules_set_updated_at
  BEFORE UPDATE ON public.assignment_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Add business_unit to contacts so rules can match on it (optional).
ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS business_unit text;
