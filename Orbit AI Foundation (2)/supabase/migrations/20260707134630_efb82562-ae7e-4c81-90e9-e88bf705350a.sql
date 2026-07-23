
-- 1. Platform admin role enum
DO $$ BEGIN
  CREATE TYPE public.platform_role AS ENUM ('super_admin', 'support');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Platform admins table
CREATE TABLE IF NOT EXISTS public.platform_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.platform_role NOT NULL DEFAULT 'super_admin',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  UNIQUE (user_id, role)
);

GRANT SELECT ON public.platform_admins TO authenticated;
GRANT ALL ON public.platform_admins TO service_role;

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

-- 3. Helper: is caller a platform admin (bypasses RLS)
CREATE OR REPLACE FUNCTION public.is_platform_admin(_user_id uuid, _role public.platform_role DEFAULT NULL)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.platform_admins
    WHERE user_id = _user_id
      AND (_role IS NULL OR role = _role)
  );
$$;

-- 4. RLS policies (created after helper exists)
DROP POLICY IF EXISTS "self_view_platform_admin" ON public.platform_admins;
CREATE POLICY "self_view_platform_admin" ON public.platform_admins
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "super_admin_manage_platform_admins" ON public.platform_admins;
CREATE POLICY "super_admin_manage_platform_admins" ON public.platform_admins
  FOR ALL TO authenticated
  USING (public.is_platform_admin(auth.uid(), 'super_admin'))
  WITH CHECK (public.is_platform_admin(auth.uid(), 'super_admin'));

-- 5. Bootstrap: first signed-in user can claim super admin if none exists
CREATE OR REPLACE FUNCTION public.claim_super_admin()
RETURNS public.platform_admins
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  _existing int;
  _row public.platform_admins;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'must be signed in';
  END IF;
  SELECT count(*) INTO _existing FROM public.platform_admins;
  IF _existing > 0 THEN
    RAISE EXCEPTION 'a platform admin already exists — ask them to grant you access';
  END IF;
  INSERT INTO public.platform_admins (user_id, role, created_by)
  VALUES (auth.uid(), 'super_admin', auth.uid())
  RETURNING * INTO _row;
  RETURN _row;
END $$;

-- 6. Grant/revoke helpers for existing super admins
CREATE OR REPLACE FUNCTION public.grant_platform_admin(_user_id uuid, _role public.platform_role DEFAULT 'support')
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'only super admins can grant platform roles';
  END IF;
  INSERT INTO public.platform_admins (user_id, role, created_by)
  VALUES (_user_id, _role, auth.uid())
  ON CONFLICT (user_id, role) DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION public.revoke_platform_admin(_user_id uuid, _role public.platform_role)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'only super admins can revoke platform roles';
  END IF;
  IF _user_id = auth.uid() AND _role = 'super_admin' THEN
    IF (SELECT count(*) FROM public.platform_admins WHERE role = 'super_admin') <= 1 THEN
      RAISE EXCEPTION 'cannot remove the last super admin';
    END IF;
  END IF;
  DELETE FROM public.platform_admins WHERE user_id = _user_id AND role = _role;
END $$;

-- 7. Admin dashboard RPCs
CREATE OR REPLACE FUNCTION public.admin_platform_stats()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE _out jsonb;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  SELECT jsonb_build_object(
    'workspaces_total', (SELECT count(*) FROM public.workspaces),
    'workspaces_new_30d', (SELECT count(*) FROM public.workspaces WHERE created_at > now() - interval '30 days'),
    'users_total', (SELECT count(*) FROM auth.users),
    'users_new_30d', (SELECT count(*) FROM auth.users WHERE created_at > now() - interval '30 days'),
    'subs_active', (SELECT count(*) FROM public.subscriptions WHERE status = 'active'),
    'subs_trialing', (SELECT count(*) FROM public.subscriptions WHERE status = 'trialing'),
    'subs_past_due', (SELECT count(*) FROM public.subscriptions WHERE status = 'past_due'),
    'mrr_cents', COALESCE((
      SELECT sum(CASE WHEN s.billing_interval = 'yearly'
                      THEN p.price_yearly_cents / 12
                      ELSE p.price_monthly_cents END)
      FROM public.subscriptions s JOIN public.plans p ON p.id = s.plan_id
      WHERE s.status IN ('active','trialing')
    ), 0),
    'plan_breakdown', COALESCE((
      SELECT jsonb_object_agg(p.code, cnt)
      FROM (
        SELECT p.code, count(*)::int AS cnt
        FROM public.subscriptions s
        JOIN public.plans p ON p.id = s.plan_id
        GROUP BY p.code
      ) p
    ), '{}'::jsonb)
  ) INTO _out;
  RETURN _out;
END $$;

CREATE OR REPLACE FUNCTION public.admin_list_workspaces(_limit int DEFAULT 100, _offset int DEFAULT 0, _search text DEFAULT NULL)
RETURNS TABLE (
  id uuid, name text, slug text, plan text, owner_id uuid,
  owner_email text, member_count bigint, created_at timestamptz,
  subscription_status text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN QUERY
  SELECT w.id, w.name, w.slug, w.plan::text, w.owner_id,
         pr.email, (SELECT count(*) FROM public.workspace_members m WHERE m.workspace_id = w.id),
         w.created_at, s.status::text
  FROM public.workspaces w
  LEFT JOIN public.profiles pr ON pr.id = w.owner_id
  LEFT JOIN public.subscriptions s ON s.workspace_id = w.id
  WHERE _search IS NULL OR w.name ILIKE '%'||_search||'%' OR pr.email ILIKE '%'||_search||'%'
  ORDER BY w.created_at DESC
  LIMIT _limit OFFSET _offset;
END $$;

CREATE OR REPLACE FUNCTION public.admin_list_users(_limit int DEFAULT 100, _offset int DEFAULT 0, _search text DEFAULT NULL)
RETURNS TABLE (
  id uuid, email text, full_name text, created_at timestamptz,
  workspace_count bigint, is_platform_admin boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN QUERY
  SELECT u.id, u.email::text, pr.full_name, u.created_at,
         (SELECT count(*) FROM public.workspace_members m WHERE m.user_id = u.id),
         EXISTS(SELECT 1 FROM public.platform_admins pa WHERE pa.user_id = u.id)
  FROM auth.users u
  LEFT JOIN public.profiles pr ON pr.id = u.id
  WHERE _search IS NULL OR u.email ILIKE '%'||_search||'%' OR pr.full_name ILIKE '%'||_search||'%'
  ORDER BY u.created_at DESC
  LIMIT _limit OFFSET _offset;
END $$;

CREATE OR REPLACE FUNCTION public.admin_list_subscriptions(_limit int DEFAULT 100, _offset int DEFAULT 0)
RETURNS TABLE (
  workspace_id uuid, workspace_name text, plan_code text, plan_name text,
  status text, billing_interval text, current_period_end timestamptz,
  trial_ends_at timestamptz, mrr_cents int
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN QUERY
  SELECT s.workspace_id, w.name, p.code, p.name, s.status::text, s.billing_interval,
         s.current_period_end, s.trial_ends_at,
         (CASE WHEN s.billing_interval = 'yearly' THEN p.price_yearly_cents/12 ELSE p.price_monthly_cents END)::int
  FROM public.subscriptions s
  JOIN public.workspaces w ON w.id = s.workspace_id
  JOIN public.plans p ON p.id = s.plan_id
  ORDER BY s.updated_at DESC
  LIMIT _limit OFFSET _offset;
END $$;

CREATE OR REPLACE FUNCTION public.admin_platform_admins()
RETURNS TABLE (
  id uuid, user_id uuid, email text, full_name text,
  role public.platform_role, created_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN QUERY
  SELECT pa.id, pa.user_id, u.email::text, pr.full_name, pa.role, pa.created_at
  FROM public.platform_admins pa
  JOIN auth.users u ON u.id = pa.user_id
  LEFT JOIN public.profiles pr ON pr.id = pa.user_id
  ORDER BY pa.created_at ASC;
END $$;
