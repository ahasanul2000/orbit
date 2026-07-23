
-- 1. Fix profiles SELECT policy: restrict to self or shared workspace members
CREATE OR REPLACE FUNCTION public.shares_workspace_with(_a uuid, _b uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members m1
    JOIN public.workspace_members m2 ON m1.workspace_id = m2.workspace_id
    WHERE m1.user_id = _a AND m2.user_id = _b
  );
$$;

DROP POLICY IF EXISTS profiles_self_select ON public.profiles;
CREATE POLICY profiles_self_select ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.shares_workspace_with(auth.uid(), id));

-- 2. Coupons: drop public read; only super admins (via existing manage policy + RPCs) can read
DROP POLICY IF EXISTS "authenticated read active coupons" ON public.coupons;

-- 3. Restrict admin-only policies to authenticated role instead of public
DROP POLICY IF EXISTS "super admins manage coupons" ON public.coupons;
CREATE POLICY "super admins manage coupons" ON public.coupons
  FOR ALL TO authenticated
  USING (public.is_platform_admin(auth.uid(), 'super_admin'::platform_role))
  WITH CHECK (public.is_platform_admin(auth.uid(), 'super_admin'::platform_role));

DROP POLICY IF EXISTS "super admins manage announcements" ON public.platform_announcements;
CREATE POLICY "super admins manage announcements" ON public.platform_announcements
  FOR ALL TO authenticated
  USING (public.is_platform_admin(auth.uid(), 'super_admin'::platform_role))
  WITH CHECK (public.is_platform_admin(auth.uid(), 'super_admin'::platform_role));

DROP POLICY IF EXISTS "anyone can read live announcements" ON public.platform_announcements;
CREATE POLICY "authenticated read live announcements" ON public.platform_announcements
  FOR SELECT TO authenticated
  USING (published = true AND (ends_at IS NULL OR ends_at > now()));

DROP POLICY IF EXISTS "super admins manage flags" ON public.workspace_feature_flags;
CREATE POLICY "super admins manage flags" ON public.workspace_feature_flags
  FOR ALL TO authenticated
  USING (public.is_platform_admin(auth.uid(), 'super_admin'::platform_role))
  WITH CHECK (public.is_platform_admin(auth.uid(), 'super_admin'::platform_role));

DROP POLICY IF EXISTS "members read own workspace flags" ON public.workspace_feature_flags;
CREATE POLICY "members read own workspace flags" ON public.workspace_feature_flags
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

-- 4. Set search_path on functions missing it
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE OR REPLACE FUNCTION public.match_workspace_knowledge(_workspace_id uuid, _query vector, _limit integer DEFAULT 5)
RETURNS TABLE(id uuid, source_id uuid, content text, similarity double precision)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  select c.id, c.source_id, c.content, 1 - (c.embedding <=> _query) as similarity
  from public.knowledge_chunks c
  where c.workspace_id = _workspace_id
  order by c.embedding <=> _query
  limit _limit
$$;

CREATE OR REPLACE FUNCTION public.match_agent_knowledge(_agent_id uuid, _query vector, _limit integer DEFAULT 5)
RETURNS TABLE(id uuid, source_id uuid, content text, similarity double precision)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  select c.id, c.source_id, c.content, 1 - (c.embedding <=> _query) as similarity
  from public.knowledge_chunks c
  where c.source_id in (select source_id from public.agent_knowledge_sources where agent_id = _agent_id)
  order by c.embedding <=> _query
  limit _limit
$$;

-- 5. Revoke EXECUTE on privileged SECURITY DEFINER admin RPCs from anon + PUBLIC
-- (authenticated retains access; internal is_platform_admin() checks enforce authorization)
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef = true
      AND (p.proname LIKE 'admin\_%' ESCAPE '\'
           OR p.proname IN ('grant_platform_admin','claim_super_admin'))
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', r.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', r.sig);
  END LOOP;
END $$;
