-- Migration: 20261017000000_update_subscriptions_mrr_to_bdt.sql
-- 1. Updates admin_list_subscriptions to show all active workspaces with 0 BDT for admin activations
-- 2. Updates admin_set_workspace_plan with upsert capability and provider = 'admin'
-- 3. Updates admin_platform_stats and admin_revenue_trend to calculate revenue only from real payment gateways
-- 4. Syncs existing workspaces and subscriptions to provider = 'admin' and generates 0 BDT invoices

-- Update admin_set_workspace_plan
CREATE OR REPLACE FUNCTION public.admin_set_workspace_plan(
  _workspace_id uuid,
  _plan_code text,
  _interval text DEFAULT 'monthly'::text,
  _status text DEFAULT 'active'::text
)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE 
  _plan public.plans%ROWTYPE;
BEGIN
  IF NOT public.is_platform_admin(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'only super admins can change workspace plans';
  END IF;
  SELECT * INTO _plan FROM public.plans WHERE code = _plan_code;
  IF _plan.id IS NULL THEN RAISE EXCEPTION 'unknown plan %', _plan_code; END IF;

  INSERT INTO public.subscriptions (
    workspace_id,
    plan_id,
    plan,
    billing_interval,
    status,
    current_period_end,
    cancel_at_period_end,
    seats,
    provider,
    updated_at
  ) VALUES (
    _workspace_id,
    _plan.id,
    (CASE WHEN _plan.code IN ('free','starter','pro','enterprise','trial','professional','business')
          THEN _plan.code::public.workspace_plan ELSE 'free'::public.workspace_plan END),
    _interval,
    _status::public.subscription_status,
    now() + CASE WHEN _interval='yearly' THEN interval '1 year' ELSE interval '1 month' END,
    false,
    1,
    'admin',
    now()
  )
  ON CONFLICT (workspace_id) DO UPDATE
  SET plan_id = EXCLUDED.plan_id,
      plan = EXCLUDED.plan,
      billing_interval = EXCLUDED.billing_interval,
      status = EXCLUDED.status,
      current_period_end = EXCLUDED.current_period_end,
      cancel_at_period_end = false,
      provider = COALESCE(public.subscriptions.provider, 'admin'),
      updated_at = now();

  UPDATE public.workspaces 
  SET plan = (CASE WHEN _plan.code IN ('free','starter','pro','enterprise','trial','professional','business')
                   THEN _plan.code::public.workspace_plan ELSE plan END),
      status = (CASE WHEN _status = 'active' THEN 'active'::public.workspace_status ELSE status END),
      updated_at = now() 
  WHERE id = _workspace_id;
END $function$;

-- Update admin_list_subscriptions
CREATE OR REPLACE FUNCTION public.admin_list_subscriptions(_limit integer DEFAULT 100, _offset integer DEFAULT 0)
 RETURNS TABLE(
   workspace_id uuid,
   workspace_name text,
   plan_code text,
   plan_name text,
   status text,
   billing_interval text,
   current_period_end timestamp with time zone,
   trial_ends_at timestamp with time zone,
   mrr_cents integer
 )
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  RETURN QUERY
  SELECT 
    w.id AS workspace_id,
    w.name AS workspace_name,
    COALESCE(p.code, w.plan::text, 'free') AS plan_code,
    COALESCE(p.name, initcap(COALESCE(p.code, w.plan::text, 'free'))) AS plan_name,
    COALESCE(s.status::text, w.status::text, 'active') AS status,
    COALESCE(s.billing_interval, 'monthly') AS billing_interval,
    s.current_period_end,
    s.trial_ends_at,
    (CASE 
       WHEN s.provider IS NULL OR s.provider = 'admin' OR s.provider = 'manual' THEN 0
       WHEN s.billing_interval = 'yearly' THEN (p.price_yearly_cents / 12)
       ELSE COALESCE(p.price_monthly_cents, 0)
     END)::int AS mrr_cents
  FROM public.workspaces w
  LEFT JOIN public.subscriptions s ON s.workspace_id = w.id
  LEFT JOIN public.plans p ON (p.id = s.plan_id OR p.code = w.plan::text)
  WHERE w.status != 'deleted'
  ORDER BY COALESCE(s.updated_at, w.updated_at) DESC
  LIMIT _limit OFFSET _offset;
END $function$;

-- Update admin_platform_stats
CREATE OR REPLACE FUNCTION public.admin_platform_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _out jsonb;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  SELECT jsonb_build_object(
    'workspaces_total', (SELECT count(*) FROM public.workspaces WHERE status != 'deleted'),
    'workspaces_new_30d', (SELECT count(*) FROM public.workspaces WHERE created_at > now() - interval '30 days' AND status != 'deleted'),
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
        AND s.provider IS NOT NULL
        AND s.provider NOT IN ('admin', 'manual')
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
END $function$;

-- Update admin_revenue_trend
CREATE OR REPLACE FUNCTION public.admin_revenue_trend(_months integer DEFAULT 12)
 RETURNS TABLE(month date, mrr_cents bigint, active_subs integer, new_subs integer, churned_subs integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  WITH months AS (
    SELECT generate_series(
      date_trunc('month', now())::date - ((_months - 1) || ' months')::interval,
      date_trunc('month', now())::date,
      '1 month'
    )::date AS month
  )
  SELECT
    m.month,
    COALESCE(SUM(
      CASE WHEN s.created_at <= (m.month + interval '1 month')
            AND (s.canceled_at IS NULL OR s.canceled_at > m.month)
            AND s.status IN ('active','trialing')
            AND s.provider IS NOT NULL
            AND s.provider NOT IN ('admin', 'manual')
      THEN (CASE WHEN s.billing_interval='yearly' THEN p.price_yearly_cents/12 ELSE p.price_monthly_cents END)
      ELSE 0 END
    ), 0)::bigint AS mrr_cents,
    COUNT(s.id) FILTER (
      WHERE s.created_at <= (m.month + interval '1 month')
        AND (s.canceled_at IS NULL OR s.canceled_at > m.month)
        AND s.status IN ('active','trialing')
    )::int AS active_subs,
    COUNT(s.id) FILTER (
      WHERE s.created_at >= m.month AND s.created_at < (m.month + interval '1 month')
    )::int AS new_subs,
    COUNT(s.id) FILTER (
      WHERE s.canceled_at IS NOT NULL
        AND s.canceled_at >= m.month
        AND s.canceled_at < (m.month + interval '1 month')
    )::int AS churned_subs
  FROM months m
  LEFT JOIN public.subscriptions s ON true
  LEFT JOIN public.plans p ON p.id = s.plan_id
  GROUP BY m.month
  ORDER BY m.month;
END $function$;

-- 5. Data Migration: Mark existing subscriptions as admin manual (0 BDT)
UPDATE public.subscriptions
SET provider = 'admin'
WHERE provider IS NULL;

-- 6. Insert subscription rows for any active workspaces that don't have one
INSERT INTO public.subscriptions (
  workspace_id,
  plan_id,
  plan,
  billing_interval,
  status,
  current_period_end,
  cancel_at_period_end,
  seats,
  provider,
  updated_at
)
SELECT 
  w.id,
  COALESCE(p.id, (SELECT id FROM public.plans WHERE code = 'starter' LIMIT 1)),
  w.plan,
  'monthly',
  'active'::public.subscription_status,
  now() + interval '1 month',
  false,
  1,
  'admin',
  now()
FROM public.workspaces w
LEFT JOIN public.subscriptions s ON s.workspace_id = w.id
LEFT JOIN public.plans p ON p.code = w.plan::text
WHERE s.id IS NULL AND w.status != 'deleted'
ON CONFLICT (workspace_id) DO NOTHING;
