
CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TABLE public.email_journeys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  trigger_type text NOT NULL DEFAULT 'manual',
  trigger_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  from_name text,
  from_email text,
  reply_to text,
  status text NOT NULL DEFAULT 'draft',
  enrolled_count integer NOT NULL DEFAULT 0,
  completed_count integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.email_journeys(workspace_id, status);

CREATE TABLE public.journey_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journey_id uuid NOT NULL REFERENCES public.email_journeys(id) ON DELETE CASCADE,
  step_order integer NOT NULL,
  step_type text NOT NULL DEFAULT 'email',
  delay_minutes integer NOT NULL DEFAULT 0,
  subject text,
  body_html text,
  body_text text,
  condition jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (journey_id, step_order)
);
CREATE INDEX ON public.journey_steps(journey_id, step_order);

CREATE TABLE public.journey_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  journey_id uuid NOT NULL REFERENCES public.email_journeys(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE,
  recipient_email text NOT NULL,
  current_step integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active',
  next_run_at timestamptz NOT NULL DEFAULT now(),
  last_step_sent_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (journey_id, recipient_email)
);
CREATE INDEX ON public.journey_enrollments(status, next_run_at);
CREATE INDEX ON public.journey_enrollments(workspace_id, journey_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_journeys TO authenticated;
GRANT ALL ON public.email_journeys TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.journey_steps TO authenticated;
GRANT ALL ON public.journey_steps TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.journey_enrollments TO authenticated;
GRANT ALL ON public.journey_enrollments TO service_role;

ALTER TABLE public.email_journeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journey_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journey_enrollments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "wm manage journeys" ON public.email_journeys FOR ALL
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "wm manage journey steps" ON public.journey_steps FOR ALL
  USING (EXISTS (SELECT 1 FROM public.email_journeys j WHERE j.id = journey_steps.journey_id AND public.is_workspace_member(j.workspace_id, auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.email_journeys j WHERE j.id = journey_steps.journey_id AND public.is_workspace_member(j.workspace_id, auth.uid())));

CREATE POLICY "wm view enrollments" ON public.journey_enrollments FOR SELECT
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "wm update enrollments" ON public.journey_enrollments FOR UPDATE
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

CREATE TRIGGER trg_email_journeys_upd BEFORE UPDATE ON public.email_journeys
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_journey_steps_upd BEFORE UPDATE ON public.journey_steps
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.enroll_in_journey(
  _workspace_id uuid, _journey_id uuid, _email text,
  _contact_id uuid DEFAULT NULL, _metadata jsonb DEFAULT '{}'::jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid; _first_delay integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.email_journeys WHERE id = _journey_id AND workspace_id = _workspace_id AND status = 'active') THEN
    RAISE EXCEPTION 'journey not active';
  END IF;
  SELECT COALESCE(MIN(delay_minutes), 0) INTO _first_delay
    FROM public.journey_steps WHERE journey_id = _journey_id AND step_order = 0;
  INSERT INTO public.journey_enrollments (workspace_id, journey_id, contact_id, recipient_email, next_run_at, metadata)
    VALUES (_workspace_id, _journey_id, _contact_id, lower(_email), now() + make_interval(mins => COALESCE(_first_delay,0)), COALESCE(_metadata,'{}'::jsonb))
    ON CONFLICT (journey_id, recipient_email) DO UPDATE SET status = 'active', next_run_at = EXCLUDED.next_run_at
    RETURNING id INTO _id;
  UPDATE public.email_journeys SET enrolled_count = enrolled_count + 1 WHERE id = _journey_id;
  RETURN _id;
END; $$;

GRANT EXECUTE ON FUNCTION public.enroll_in_journey(uuid, uuid, text, uuid, jsonb) TO authenticated, service_role;
