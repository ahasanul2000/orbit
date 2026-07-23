
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.agent_deployments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES public.ai_agents(id) ON DELETE CASCADE,
  integration_id uuid NOT NULL REFERENCES public.integrations(id) ON DELETE CASCADE,
  is_enabled boolean NOT NULL DEFAULT true,
  business_hours jsonb NOT NULL DEFAULT '{"tz":"UTC","always":true}'::jsonb,
  handoff_keywords text[] NOT NULL DEFAULT ARRAY['human','agent','representative','operator']::text[],
  handoff_message text NOT NULL DEFAULT 'A human teammate will take it from here — hang tight!',
  out_of_hours_message text NOT NULL DEFAULT 'Thanks for reaching out! We''re currently offline and will reply during business hours.',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (integration_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_deployments TO authenticated;
GRANT ALL ON public.agent_deployments TO service_role;

ALTER TABLE public.agent_deployments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can manage their workspace deployments"
  ON public.agent_deployments FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.workspace_members wm
      WHERE wm.workspace_id = agent_deployments.workspace_id
        AND wm.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspace_members wm
      WHERE wm.workspace_id = agent_deployments.workspace_id
        AND wm.user_id = auth.uid()
    )
  );

CREATE TRIGGER trg_agent_deployments_set_updated_at
  BEFORE UPDATE ON public.agent_deployments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS agent_deployments_workspace_idx ON public.agent_deployments(workspace_id);
CREATE INDEX IF NOT EXISTS agent_deployments_agent_idx ON public.agent_deployments(agent_id);
