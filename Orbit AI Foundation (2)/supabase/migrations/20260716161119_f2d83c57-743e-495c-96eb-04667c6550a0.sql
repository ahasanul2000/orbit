
-- Revoke EXECUTE from PUBLIC and anon on all SECURITY DEFINER functions in public schema.
-- Then revoke authenticated EXECUTE on admin-only / trigger-only functions (only reachable via service_role or as triggers).
-- Keep authenticated EXECUTE for functions the app calls with user-scoped clients.

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid, p.proname, pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef = true
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC, anon, authenticated', r.proname, r.args);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO service_role', r.proname, r.args);
  END LOOP;
END $$;

-- Grant EXECUTE back to authenticated only for user-callable functions.
GRANT EXECUTE ON FUNCTION public.is_workspace_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.workspace_role(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shares_workspace_with(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_platform_admin(uuid, public.platform_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_usage(uuid, text, bigint, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.change_workspace_plan(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.enroll_in_journey(uuid, uuid, text, uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.match_contacts_for_segment(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.recount_segment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_segment_journeys(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.workspace_plan_snapshot(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_super_admin() TO authenticated;
