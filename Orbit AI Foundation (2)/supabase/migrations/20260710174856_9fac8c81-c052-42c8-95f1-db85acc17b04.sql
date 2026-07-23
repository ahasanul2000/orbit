
-- ============ TABLES ============

CREATE TABLE public.platform_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  level text NOT NULL DEFAULT 'info' CHECK (level IN ('info','warning','critical','success')),
  published boolean NOT NULL DEFAULT true,
  dismissible boolean NOT NULL DEFAULT true,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.platform_announcements TO anon, authenticated;
GRANT ALL ON public.platform_announcements TO service_role;
ALTER TABLE public.platform_announcements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "anyone can read live announcements" ON public.platform_announcements
  FOR SELECT USING (published = true AND (ends_at IS NULL OR ends_at > now()));
CREATE POLICY "super admins manage announcements" ON public.platform_announcements
  FOR ALL USING (public.is_platform_admin(auth.uid(),'super_admin'))
  WITH CHECK (public.is_platform_admin(auth.uid(),'super_admin'));
CREATE TRIGGER set_announcements_updated BEFORE UPDATE ON public.platform_announcements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.workspace_feature_flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  flag_key text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, flag_key)
);
GRANT SELECT ON public.workspace_feature_flags TO authenticated;
GRANT ALL ON public.workspace_feature_flags TO service_role;
ALTER TABLE public.workspace_feature_flags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read own workspace flags" ON public.workspace_feature_flags
  FOR SELECT USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE POLICY "super admins manage flags" ON public.workspace_feature_flags
  FOR ALL USING (public.is_platform_admin(auth.uid(),'super_admin'))
  WITH CHECK (public.is_platform_admin(auth.uid(),'super_admin'));
CREATE TRIGGER set_flags_updated BEFORE UPDATE ON public.workspace_feature_flags
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  description text,
  discount_percent int CHECK (discount_percent BETWEEN 1 AND 100),
  discount_cents int CHECK (discount_cents >= 0),
  currency text DEFAULT 'USD',
  duration text NOT NULL DEFAULT 'once' CHECK (duration IN ('once','forever','repeating')),
  duration_months int,
  max_redemptions int,
  redeemed_count int NOT NULL DEFAULT 0,
  valid_from timestamptz DEFAULT now(),
  valid_until timestamptz,
  active boolean NOT NULL DEFAULT true,
  applies_to_plans text[] DEFAULT '{}',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (discount_percent IS NOT NULL OR discount_cents IS NOT NULL)
);
GRANT SELECT ON public.coupons TO authenticated;
GRANT ALL ON public.coupons TO service_role;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "authenticated read active coupons" ON public.coupons
  FOR SELECT USING (active = true);
CREATE POLICY "super admins manage coupons" ON public.coupons
  FOR ALL USING (public.is_platform_admin(auth.uid(),'super_admin'))
  WITH CHECK (public.is_platform_admin(auth.uid(),'super_admin'));
CREATE TRIGGER set_coupons_updated BEFORE UPDATE ON public.coupons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ RPCs ============

-- Revenue trend by month (last 12 months) based on active subs snapshot
CREATE OR REPLACE FUNCTION public.admin_revenue_trend(_months int DEFAULT 12)
RETURNS TABLE(month date, mrr_cents bigint, active_subs int, new_subs int, churned_subs int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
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
      THEN (CASE WHEN s.billing_interval='yearly' THEN p.price_yearly_cents/12 ELSE p.price_monthly_cents END)
      ELSE 0 END
    ), 0)::bigint AS mrr_cents,
    COUNT(*) FILTER (
      WHERE s.created_at <= (m.month + interval '1 month')
        AND (s.canceled_at IS NULL OR s.canceled_at > m.month)
        AND s.status IN ('active','trialing')
    )::int AS active_subs,
    COUNT(*) FILTER (
      WHERE s.created_at >= m.month AND s.created_at < (m.month + interval '1 month')
    )::int AS new_subs,
    COUNT(*) FILTER (
      WHERE s.canceled_at IS NOT NULL
        AND s.canceled_at >= m.month
        AND s.canceled_at < (m.month + interval '1 month')
    )::int AS churned_subs
  FROM months m
  LEFT JOIN public.subscriptions s ON true
  LEFT JOIN public.plans p ON p.id = s.plan_id
  GROUP BY m.month
  ORDER BY m.month;
END $$;

-- Workspace growth daily (last 30d)
CREATE OR REPLACE FUNCTION public.admin_growth_daily(_days int DEFAULT 30)
RETURNS TABLE(day date, new_workspaces int, new_users int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  WITH days AS (
    SELECT generate_series(current_date - (_days - 1), current_date, '1 day')::date AS day
  )
  SELECT
    d.day,
    (SELECT count(*)::int FROM public.workspaces w WHERE w.created_at::date = d.day),
    (SELECT count(*)::int FROM auth.users u WHERE u.created_at::date = d.day)
  FROM days d
  ORDER BY d.day;
END $$;

-- AI cost per workspace (current month) — tokens converted at $0.002/1k assumed
CREATE OR REPLACE FUNCTION public.admin_ai_cost_leaderboard(_limit int DEFAULT 20)
RETURNS TABLE(workspace_id uuid, workspace_name text, tokens bigint, messages bigint, est_cost_cents bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  SELECT
    w.id, w.name,
    COALESCE(SUM(CASE WHEN uc.metric = 'ai_tokens' THEN uc.value ELSE 0 END), 0)::bigint AS tokens,
    COALESCE(SUM(CASE WHEN uc.metric = 'monthly_messages' THEN uc.value ELSE 0 END), 0)::bigint AS messages,
    (COALESCE(SUM(CASE WHEN uc.metric = 'ai_tokens' THEN uc.value ELSE 0 END), 0) * 2 / 1000)::bigint AS est_cost_cents
  FROM public.workspaces w
  LEFT JOIN public.usage_counters uc
    ON uc.workspace_id = w.id
   AND uc.period_start = date_trunc('month', now())::date
  GROUP BY w.id, w.name
  ORDER BY tokens DESC NULLS LAST
  LIMIT _limit;
END $$;

-- System health snapshot
CREATE OR REPLACE FUNCTION public.admin_system_health()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _out jsonb;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT jsonb_build_object(
    'db_size_bytes', pg_database_size(current_database()),
    'table_sizes', COALESCE((
      SELECT jsonb_object_agg(tbl, sz) FROM (
        SELECT relname AS tbl, pg_total_relation_size(c.oid) AS sz
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
        ORDER BY pg_total_relation_size(c.oid) DESC LIMIT 10
      ) t
    ), '{}'::jsonb),
    'webhooks_24h', jsonb_build_object(
      'total', (SELECT count(*) FROM public.webhook_deliveries WHERE created_at > now() - interval '24 hours'),
      'failed', (SELECT count(*) FROM public.webhook_deliveries WHERE created_at > now() - interval '24 hours' AND status = 'failed')
    ),
    'automation_runs_24h', jsonb_build_object(
      'total', (SELECT count(*) FROM public.automation_runs WHERE started_at > now() - interval '24 hours'),
      'failed', (SELECT count(*) FROM public.automation_runs WHERE started_at > now() - interval '24 hours' AND status = 'failed')
    ),
    'messages_24h', (SELECT count(*) FROM public.messages WHERE created_at > now() - interval '24 hours'),
    'signups_24h', (SELECT count(*) FROM auth.users WHERE created_at > now() - interval '24 hours'),
    'active_users_24h', (SELECT count(DISTINCT sender_id) FROM public.messages WHERE created_at > now() - interval '24 hours' AND sender_id IS NOT NULL)
  ) INTO _out;
  RETURN _out;
END $$;

-- Invoices list (admin) & refund
CREATE OR REPLACE FUNCTION public.admin_list_invoices(_limit int DEFAULT 100, _offset int DEFAULT 0, _status text DEFAULT NULL)
RETURNS TABLE(id uuid, workspace_id uuid, workspace_name text, number text, status text, amount_cents int, currency text, created_at timestamptz, paid_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  SELECT i.id, i.workspace_id, w.name, i.number, i.status, i.amount_cents, i.currency, i.created_at, i.paid_at
  FROM public.invoices i
  LEFT JOIN public.workspaces w ON w.id = i.workspace_id
  WHERE _status IS NULL OR i.status = _status
  ORDER BY i.created_at DESC
  LIMIT _limit OFFSET _offset;
END $$;

CREATE OR REPLACE FUNCTION public.admin_refund_invoice(_invoice_id uuid, _reason text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(),'super_admin') THEN
    RAISE EXCEPTION 'only super admins can refund';
  END IF;
  UPDATE public.invoices SET status = 'refunded', refunded_at = now(), refund_reason = _reason
  WHERE id = _invoice_id;
  INSERT INTO public.audit_logs(workspace_id, actor_id, action, target, metadata)
  SELECT workspace_id, auth.uid(), 'invoice.refunded', _invoice_id::text, jsonb_build_object('reason', _reason)
  FROM public.invoices WHERE id = _invoice_id;
END $$;

-- add refund columns if missing
DO $$ BEGIN
  ALTER TABLE public.invoices ADD COLUMN refunded_at timestamptz;
EXCEPTION WHEN duplicate_column THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.invoices ADD COLUMN refund_reason text;
EXCEPTION WHEN duplicate_column THEN NULL; END $$;

-- Coupons admin RPCs
CREATE OR REPLACE FUNCTION public.admin_list_coupons()
RETURNS SETOF public.coupons LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT * FROM public.coupons ORDER BY created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.admin_upsert_coupon(
  _id uuid, _code text, _description text, _discount_percent int, _discount_cents int,
  _duration text, _duration_months int, _max_redemptions int,
  _valid_until timestamptz, _active boolean, _applies_to_plans text[]
) RETURNS public.coupons
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _row public.coupons;
BEGIN
  IF NOT public.is_platform_admin(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _id IS NULL THEN
    INSERT INTO public.coupons(code, description, discount_percent, discount_cents, duration, duration_months, max_redemptions, valid_until, active, applies_to_plans, created_by)
    VALUES (_code, _description, _discount_percent, _discount_cents, COALESCE(_duration,'once'), _duration_months, _max_redemptions, _valid_until, COALESCE(_active,true), COALESCE(_applies_to_plans,'{}'), auth.uid())
    RETURNING * INTO _row;
  ELSE
    UPDATE public.coupons SET
      code = COALESCE(_code, code),
      description = COALESCE(_description, description),
      discount_percent = _discount_percent,
      discount_cents = _discount_cents,
      duration = COALESCE(_duration, duration),
      duration_months = _duration_months,
      max_redemptions = _max_redemptions,
      valid_until = _valid_until,
      active = COALESCE(_active, active),
      applies_to_plans = COALESCE(_applies_to_plans, applies_to_plans),
      updated_at = now()
    WHERE id = _id RETURNING * INTO _row;
  END IF;
  RETURN _row;
END $$;

CREATE OR REPLACE FUNCTION public.admin_delete_coupon(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  DELETE FROM public.coupons WHERE id = _id;
END $$;

-- Announcements admin RPCs
CREATE OR REPLACE FUNCTION public.admin_list_announcements()
RETURNS SETOF public.platform_announcements
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT * FROM public.platform_announcements ORDER BY created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.admin_upsert_announcement(
  _id uuid, _title text, _body text, _level text,
  _published boolean, _dismissible boolean, _ends_at timestamptz
) RETURNS public.platform_announcements
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _row public.platform_announcements;
BEGIN
  IF NOT public.is_platform_admin(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _id IS NULL THEN
    INSERT INTO public.platform_announcements(title, body, level, published, dismissible, ends_at, created_by)
    VALUES (_title, _body, COALESCE(_level,'info'), COALESCE(_published,true), COALESCE(_dismissible,true), _ends_at, auth.uid())
    RETURNING * INTO _row;
  ELSE
    UPDATE public.platform_announcements SET
      title = COALESCE(_title, title), body = COALESCE(_body, body),
      level = COALESCE(_level, level), published = COALESCE(_published, published),
      dismissible = COALESCE(_dismissible, dismissible), ends_at = _ends_at,
      updated_at = now()
    WHERE id = _id RETURNING * INTO _row;
  END IF;
  RETURN _row;
END $$;

CREATE OR REPLACE FUNCTION public.admin_delete_announcement(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  DELETE FROM public.platform_announcements WHERE id = _id;
END $$;

-- Feature flags admin RPCs
CREATE OR REPLACE FUNCTION public.admin_list_workspace_flags(_workspace_id uuid)
RETURNS SETOF public.workspace_feature_flags
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT * FROM public.workspace_feature_flags WHERE workspace_id = _workspace_id ORDER BY flag_key;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_workspace_flag(_workspace_id uuid, _flag_key text, _enabled boolean, _notes text DEFAULT NULL)
RETURNS public.workspace_feature_flags
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _row public.workspace_feature_flags;
BEGIN
  IF NOT public.is_platform_admin(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  INSERT INTO public.workspace_feature_flags(workspace_id, flag_key, enabled, notes, created_by)
  VALUES (_workspace_id, _flag_key, COALESCE(_enabled,true), _notes, auth.uid())
  ON CONFLICT (workspace_id, flag_key) DO UPDATE
    SET enabled = EXCLUDED.enabled, notes = EXCLUDED.notes, updated_at = now()
  RETURNING * INTO _row;
  RETURN _row;
END $$;

CREATE OR REPLACE FUNCTION public.admin_delete_workspace_flag(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  DELETE FROM public.workspace_feature_flags WHERE id = _id;
END $$;
