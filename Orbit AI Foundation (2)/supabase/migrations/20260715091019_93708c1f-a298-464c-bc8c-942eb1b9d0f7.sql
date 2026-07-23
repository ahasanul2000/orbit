
-- 1) is_platform_admin: bypass for service_role (so supabaseAdmin can invoke admin_* fns
--    that internally call is_platform_admin(auth.uid())).
CREATE OR REPLACE FUNCTION public.is_platform_admin(_user_id uuid, _role public.platform_role DEFAULT NULL)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT
    auth.role() = 'service_role'
    OR EXISTS (
      SELECT 1 FROM public.platform_admins
      WHERE user_id = _user_id
        AND (_role IS NULL OR role = _role)
    );
$$;

-- 2) Revoke EXECUTE from anon + authenticated (and PUBLIC) on admin-only SECURITY DEFINER
--    functions. They stay callable by service_role (and postgres owner). The app calls
--    them via supabaseAdmin after verifying the caller is a platform admin in TS.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure::text AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef = true
      AND (
        p.proname LIKE 'admin\_%' ESCAPE '\'
        OR p.proname IN ('grant_platform_admin','revoke_platform_admin','change_workspace_plan')
      )
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig);
    EXECUTE format('GRANT  EXECUTE ON FUNCTION %s TO service_role', r.sig);
  END LOOP;
END $$;
