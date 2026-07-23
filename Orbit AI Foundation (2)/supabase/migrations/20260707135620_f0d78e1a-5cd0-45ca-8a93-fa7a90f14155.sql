
-- Admin: list recent audit logs across platform
CREATE OR REPLACE FUNCTION public.admin_list_audit_logs(_limit int DEFAULT 200, _offset int DEFAULT 0)
RETURNS TABLE(id uuid, workspace_id uuid, workspace_name text, actor_id uuid, actor_email text, action text, target text, metadata jsonb, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  SELECT a.id, a.workspace_id, w.name, a.actor_id, u.email::text, a.action, a.target, a.metadata, a.created_at
  FROM public.audit_logs a
  LEFT JOIN public.workspaces w ON w.id = a.workspace_id
  LEFT JOIN auth.users u ON u.id = a.actor_id
  ORDER BY a.created_at DESC
  LIMIT _limit OFFSET _offset;
END $$;

-- Admin: list plans (all, including private)
CREATE OR REPLACE FUNCTION public.admin_list_plans()
RETURNS SETOF public.plans
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT * FROM public.plans ORDER BY sort_order NULLS LAST, price_monthly_cents;
END $$;

-- Admin: update a plan
CREATE OR REPLACE FUNCTION public.admin_update_plan(
  _id uuid,
  _name text DEFAULT NULL,
  _description text DEFAULT NULL,
  _is_public boolean DEFAULT NULL,
  _price_monthly_cents int DEFAULT NULL,
  _price_yearly_cents int DEFAULT NULL,
  _trial_days int DEFAULT NULL,
  _limit_team_members int DEFAULT NULL,
  _limit_ai_tokens int DEFAULT NULL,
  _limit_monthly_messages int DEFAULT NULL,
  _limit_contacts int DEFAULT NULL,
  _limit_storage_mb int DEFAULT NULL,
  _limit_kb_mb int DEFAULT NULL,
  _limit_automations int DEFAULT NULL,
  _limit_campaigns int DEFAULT NULL,
  _limit_channels int DEFAULT NULL,
  _sort_order int DEFAULT NULL
) RETURNS public.plans
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _row public.plans;
BEGIN
  IF NOT public.is_platform_admin(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'only super admins can edit plans';
  END IF;
  UPDATE public.plans SET
    name = COALESCE(_name, name),
    description = COALESCE(_description, description),
    is_public = COALESCE(_is_public, is_public),
    price_monthly_cents = COALESCE(_price_monthly_cents, price_monthly_cents),
    price_yearly_cents = COALESCE(_price_yearly_cents, price_yearly_cents),
    trial_days = COALESCE(_trial_days, trial_days),
    limit_team_members = COALESCE(_limit_team_members, limit_team_members),
    limit_ai_tokens = COALESCE(_limit_ai_tokens, limit_ai_tokens),
    limit_monthly_messages = COALESCE(_limit_monthly_messages, limit_monthly_messages),
    limit_contacts = COALESCE(_limit_contacts, limit_contacts),
    limit_storage_mb = COALESCE(_limit_storage_mb, limit_storage_mb),
    limit_kb_mb = COALESCE(_limit_kb_mb, limit_kb_mb),
    limit_automations = COALESCE(_limit_automations, limit_automations),
    limit_campaigns = COALESCE(_limit_campaigns, limit_campaigns),
    limit_channels = COALESCE(_limit_channels, limit_channels),
    sort_order = COALESCE(_sort_order, sort_order),
    updated_at = now()
  WHERE id = _id
  RETURNING * INTO _row;
  RETURN _row;
END $$;

-- Admin: force a workspace onto a plan
CREATE OR REPLACE FUNCTION public.admin_set_workspace_plan(_workspace_id uuid, _plan_code text, _interval text DEFAULT 'monthly', _status text DEFAULT 'active')
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _plan public.plans%ROWTYPE;
BEGIN
  IF NOT public.is_platform_admin(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'only super admins can change workspace plans';
  END IF;
  SELECT * INTO _plan FROM public.plans WHERE code = _plan_code;
  IF _plan.id IS NULL THEN RAISE EXCEPTION 'unknown plan %', _plan_code; END IF;

  UPDATE public.subscriptions
  SET plan_id = _plan.id,
      plan = (CASE WHEN _plan.code IN ('free','starter','pro','enterprise','trial','professional','business')
                   THEN _plan.code::public.workspace_plan ELSE plan END),
      billing_interval = _interval,
      status = _status::public.subscription_status,
      current_period_end = now() + CASE WHEN _interval='yearly' THEN interval '1 year' ELSE interval '1 month' END,
      cancel_at_period_end = false,
      updated_at = now()
  WHERE workspace_id = _workspace_id;

  UPDATE public.workspaces SET plan = _plan.code::public.workspace_plan, updated_at = now() WHERE id = _workspace_id;
END $$;

-- Admin: delete a workspace (cascades via FKs)
CREATE OR REPLACE FUNCTION public.admin_delete_workspace(_workspace_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'only super admins can delete workspaces';
  END IF;
  DELETE FROM public.workspaces WHERE id = _workspace_id;
END $$;

-- Admin: workspace detail snapshot
CREATE OR REPLACE FUNCTION public.admin_workspace_detail(_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _out jsonb;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT jsonb_build_object(
    'workspace', to_jsonb(w),
    'owner', jsonb_build_object('email', ou.email, 'full_name', op.full_name),
    'subscription', to_jsonb(s),
    'plan', to_jsonb(p),
    'members', COALESCE((SELECT jsonb_agg(jsonb_build_object('user_id', m.user_id, 'role', m.role, 'email', mu.email, 'full_name', mp.full_name))
                        FROM public.workspace_members m
                        LEFT JOIN auth.users mu ON mu.id = m.user_id
                        LEFT JOIN public.profiles mp ON mp.id = m.user_id
                        WHERE m.workspace_id = w.id), '[]'::jsonb),
    'counts', jsonb_build_object(
      'contacts', (SELECT count(*) FROM public.contacts WHERE workspace_id = w.id),
      'conversations', (SELECT count(*) FROM public.conversations WHERE workspace_id = w.id),
      'messages', (SELECT count(*) FROM public.messages m JOIN public.conversations c ON c.id = m.conversation_id WHERE c.workspace_id = w.id),
      'deals', (SELECT count(*) FROM public.deals WHERE workspace_id = w.id),
      'agents', (SELECT count(*) FROM public.ai_agents WHERE workspace_id = w.id)
    ),
    'usage', COALESCE((SELECT jsonb_agg(jsonb_build_object('metric', metric, 'value', value, 'period_start', period_start))
                       FROM public.usage_counters WHERE workspace_id = w.id
                       AND period_start = date_trunc('month', now())::date), '[]'::jsonb)
  ) INTO _out
  FROM public.workspaces w
  LEFT JOIN auth.users ou ON ou.id = w.owner_id
  LEFT JOIN public.profiles op ON op.id = w.owner_id
  LEFT JOIN public.subscriptions s ON s.workspace_id = w.id
  LEFT JOIN public.plans p ON p.id = s.plan_id
  WHERE w.id = _workspace_id;
  RETURN _out;
END $$;

-- Lock down: only authenticated (admin check inside)
REVOKE ALL ON FUNCTION public.admin_list_audit_logs(int, int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_list_plans() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_update_plan(uuid, text, text, boolean, int, int, int, int, int, int, int, int, int, int, int, int, int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_workspace_plan(uuid, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_workspace(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_workspace_detail(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.admin_list_audit_logs(int, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_plans() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_plan(uuid, text, text, boolean, int, int, int, int, int, int, int, int, int, int, int, int, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_workspace_plan(uuid, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_workspace(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_workspace_detail(uuid) TO authenticated;
