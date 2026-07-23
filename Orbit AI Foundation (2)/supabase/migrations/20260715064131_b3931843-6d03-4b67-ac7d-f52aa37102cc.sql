
DROP POLICY IF EXISTS "Members can manage their workspace deployments" ON public.agent_deployments;
CREATE POLICY "Members can manage their workspace deployments"
  ON public.agent_deployments FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM workspace_members wm WHERE wm.workspace_id = agent_deployments.workspace_id AND wm.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM workspace_members wm WHERE wm.workspace_id = agent_deployments.workspace_id AND wm.user_id = auth.uid()));

DROP POLICY IF EXISTS "wm manage journeys" ON public.email_journeys;
CREATE POLICY "wm manage journeys" ON public.email_journeys FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

DROP POLICY IF EXISTS "wm manage journey steps" ON public.journey_steps;
CREATE POLICY "wm manage journey steps" ON public.journey_steps FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.email_journeys j WHERE j.id = journey_steps.journey_id AND public.is_workspace_member(j.workspace_id, auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.email_journeys j WHERE j.id = journey_steps.journey_id AND public.is_workspace_member(j.workspace_id, auth.uid())));

DROP POLICY IF EXISTS "wm view enrollments" ON public.journey_enrollments;
CREATE POLICY "wm view enrollments" ON public.journey_enrollments FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

DROP POLICY IF EXISTS "wm update enrollments" ON public.journey_enrollments;
CREATE POLICY "wm update enrollments" ON public.journey_enrollments FOR UPDATE TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE p.prosecdef AND n.nspname = 'public'
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM PUBLIC, anon', r.proname, r.args);
  END LOOP;
END $$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.is_workspace_member(uuid, uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.is_platform_admin(uuid, platform_role) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.shares_workspace_with(uuid, uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.workspace_role(uuid, uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.match_contacts_for_segment(uuid, jsonb) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_segment_journeys(integer) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.recount_segment(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.grant_platform_admin(uuid, platform_role) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.revoke_platform_admin(uuid, platform_role) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_set_platform_setting(text, jsonb, boolean) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_get_platform_setting(text) FROM authenticated;
