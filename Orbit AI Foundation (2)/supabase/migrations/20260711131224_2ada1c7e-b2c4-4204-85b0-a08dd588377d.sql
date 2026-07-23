
ALTER TABLE public.automations
  ADD COLUMN IF NOT EXISTS trigger_filter jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS dedup_key_template text,
  ADD COLUMN IF NOT EXISTS retry_policy jsonb NOT NULL DEFAULT '{"max_attempts":3,"backoff_ms":2000}'::jsonb,
  ADD COLUMN IF NOT EXISTS max_runs_per_hour integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS published_graph jsonb,
  ADD COLUMN IF NOT EXISTS published_at timestamptz,
  ADD COLUMN IF NOT EXISTS published_version integer NOT NULL DEFAULT 0;

ALTER TABLE public.automation_runs
  ADD COLUMN IF NOT EXISTS resume_node_id text,
  ADD COLUMN IF NOT EXISTS next_resume_at timestamptz,
  ADD COLUMN IF NOT EXISTS dedup_key text,
  ADD COLUMN IF NOT EXISTS attempt integer NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS automation_runs_dedup_idx
  ON public.automation_runs (automation_id, dedup_key)
  WHERE dedup_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.automation_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  automation_id uuid NOT NULL REFERENCES public.automations(id) ON DELETE CASCADE,
  run_id uuid REFERENCES public.automation_runs(id) ON DELETE SET NULL,
  resume_node_id text,
  resume_at timestamptz NOT NULL DEFAULT now(),
  context jsonb NOT NULL DEFAULT '{}'::jsonb,
  attempts integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.automation_queue TO authenticated;
GRANT ALL ON public.automation_queue TO service_role;
ALTER TABLE public.automation_queue ENABLE ROW LEVEL SECURITY;
CREATE POLICY "automation_queue_ws" ON public.automation_queue
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));
CREATE INDEX IF NOT EXISTS automation_queue_due_idx
  ON public.automation_queue (status, resume_at)
  WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.automation_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  automation_id uuid NOT NULL REFERENCES public.automations(id) ON DELETE CASCADE,
  version integer NOT NULL,
  name text NOT NULL,
  description text,
  graph jsonb NOT NULL,
  trigger_type text,
  trigger_filter jsonb NOT NULL DEFAULT '{}'::jsonb,
  published_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (automation_id, version)
);
GRANT SELECT, INSERT, DELETE ON public.automation_versions TO authenticated;
GRANT ALL ON public.automation_versions TO service_role;
ALTER TABLE public.automation_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "automation_versions_ws" ON public.automation_versions
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));
