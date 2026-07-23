
-- Extend workspace_plan enum with new tiers
ALTER TYPE public.workspace_plan ADD VALUE IF NOT EXISTS 'trial';
ALTER TYPE public.workspace_plan ADD VALUE IF NOT EXISTS 'professional';
ALTER TYPE public.workspace_plan ADD VALUE IF NOT EXISTS 'business';

-- Subscription status enum
DO $$ BEGIN
  CREATE TYPE public.subscription_status AS ENUM ('trialing','active','past_due','canceled','incomplete','paused');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============ PLANS CATALOG ============
CREATE TABLE public.plans (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  sort_order int NOT NULL DEFAULT 0,
  is_public boolean NOT NULL DEFAULT true,
  price_monthly_cents int NOT NULL DEFAULT 0,
  price_yearly_cents int NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'USD',
  trial_days int NOT NULL DEFAULT 0,
  -- limits (-1 means unlimited, 0 means disabled)
  limit_team_members int NOT NULL DEFAULT 3,
  limit_ai_tokens int NOT NULL DEFAULT 0,
  limit_monthly_messages int NOT NULL DEFAULT 500,
  limit_contacts int NOT NULL DEFAULT 500,
  limit_storage_mb int NOT NULL DEFAULT 100,
  limit_kb_mb int NOT NULL DEFAULT 20,
  limit_automations int NOT NULL DEFAULT 1,
  limit_campaigns int NOT NULL DEFAULT 1,
  limit_channels int NOT NULL DEFAULT 1,
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  stripe_price_id_monthly text,
  stripe_price_id_yearly text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.plans TO anon, authenticated;
GRANT ALL ON public.plans TO service_role;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "plans_public_read" ON public.plans FOR SELECT USING (is_public = true);
CREATE TRIGGER t_plans_updated BEFORE UPDATE ON public.plans FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.plans (code, name, description, sort_order, price_monthly_cents, price_yearly_cents, trial_days,
  limit_team_members, limit_ai_tokens, limit_monthly_messages, limit_contacts, limit_storage_mb, limit_kb_mb,
  limit_automations, limit_campaigns, limit_channels, features) VALUES
('trial','Free Trial','14 days of Professional, no card required',0, 0, 0, 14,
  5, 200000, 5000, 2000, 1024, 200, 10, 5, 3,
  '["All Professional features","Priority onboarding"]'::jsonb),
('starter','Starter','For solo operators getting started',1, 2900, 29000, 0,
  3, 50000, 2500, 1000, 512, 50, 3, 2, 2,
  '["3 team members","2,500 messages / mo","Basic AI agent","Email support"]'::jsonb),
('professional','Professional','For growing teams',2, 7900, 79000, 0,
  10, 500000, 25000, 10000, 5120, 500, 25, 15, 5,
  '["10 team members","25,000 messages / mo","Advanced AI + memory","Automations","Priority support"]'::jsonb),
('business','Business','For scaling operations',3, 19900, 199000, 0,
  50, 2000000, 150000, 100000, 20480, 2048, 100, 100, 10,
  '["50 team members","150,000 messages / mo","SSO/SAML","Custom AI agents","Advanced analytics"]'::jsonb),
('enterprise','Enterprise','Custom volume & dedicated support',4, 0, 0, 0,
  -1, -1, -1, -1, -1, -1, -1, -1, -1,
  '["Unlimited everything","Dedicated CSM","Custom SLAs","24/7 phone support","On-prem AI option"]'::jsonb);

-- ============ EXTEND SUBSCRIPTIONS ============
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS plan_id uuid REFERENCES public.plans(id),
  ADD COLUMN IF NOT EXISTS billing_interval text NOT NULL DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS provider text,
  ADD COLUMN IF NOT EXISTS provider_customer_id text,
  ADD COLUMN IF NOT EXISTS provider_subscription_id text;

-- Backfill plan_id for existing subscriptions from legacy `plan` column
UPDATE public.subscriptions s
SET plan_id = p.id
FROM public.plans p
WHERE s.plan_id IS NULL AND p.code = s.plan::text;

-- Any leftover -> starter
UPDATE public.subscriptions
SET plan_id = (SELECT id FROM public.plans WHERE code='starter')
WHERE plan_id IS NULL;

ALTER TABLE public.subscriptions ALTER COLUMN plan_id SET NOT NULL;

-- ============ USAGE COUNTERS ============
CREATE TABLE public.usage_counters (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  metric text NOT NULL,
  period_start date NOT NULL,
  value bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, metric, period_start)
);
CREATE INDEX idx_usage_counters_ws ON public.usage_counters(workspace_id, period_start DESC);
GRANT SELECT ON public.usage_counters TO authenticated;
GRANT ALL ON public.usage_counters TO service_role;
ALTER TABLE public.usage_counters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usage_counters_member_read" ON public.usage_counters FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));
CREATE TRIGGER t_usage_counters_updated BEFORE UPDATE ON public.usage_counters FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ USAGE EVENTS (audit log) ============
CREATE TABLE public.usage_events (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  metric text NOT NULL,
  delta bigint NOT NULL,
  actor_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_usage_events_ws ON public.usage_events(workspace_id, created_at DESC);
GRANT SELECT ON public.usage_events TO authenticated;
GRANT ALL ON public.usage_events TO service_role;
ALTER TABLE public.usage_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "usage_events_member_read" ON public.usage_events FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

-- ============ INCREMENT USAGE RPC ============
CREATE OR REPLACE FUNCTION public.increment_usage(
  _workspace_id uuid,
  _metric text,
  _delta bigint DEFAULT 1,
  _metadata jsonb DEFAULT '{}'::jsonb
) RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _period date := date_trunc('month', now())::date;
  _new_val bigint;
BEGIN
  -- Only workspace members can increment
  IF NOT public.is_workspace_member(_workspace_id, auth.uid()) THEN
    RAISE EXCEPTION 'not a member of workspace';
  END IF;

  INSERT INTO public.usage_counters(workspace_id, metric, period_start, value)
  VALUES (_workspace_id, _metric, _period, GREATEST(_delta, 0))
  ON CONFLICT (workspace_id, metric, period_start)
  DO UPDATE SET value = public.usage_counters.value + EXCLUDED.value, updated_at = now()
  RETURNING value INTO _new_val;

  INSERT INTO public.usage_events(workspace_id, metric, delta, actor_id, metadata)
  VALUES (_workspace_id, _metric, _delta, auth.uid(), _metadata);

  RETURN _new_val;
END $$;

REVOKE ALL ON FUNCTION public.increment_usage(uuid, text, bigint, jsonb) FROM public;
GRANT EXECUTE ON FUNCTION public.increment_usage(uuid, text, bigint, jsonb) TO authenticated, service_role;

-- ============ CURRENT PLAN VIEW HELPER ============
CREATE OR REPLACE FUNCTION public.workspace_plan_snapshot(_workspace_id uuid)
RETURNS TABLE (
  plan_id uuid, plan_code text, plan_name text, status public.subscription_status,
  trial_ends_at timestamptz, current_period_end timestamptz, cancel_at_period_end boolean,
  limits jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.code, p.name,
    (s.status)::public.subscription_status,
    s.trial_ends_at, s.current_period_end, s.cancel_at_period_end,
    jsonb_build_object(
      'team_members', p.limit_team_members,
      'ai_tokens', p.limit_ai_tokens,
      'monthly_messages', p.limit_monthly_messages,
      'contacts', p.limit_contacts,
      'storage_mb', p.limit_storage_mb,
      'kb_mb', p.limit_kb_mb,
      'automations', p.limit_automations,
      'campaigns', p.limit_campaigns,
      'channels', p.limit_channels
    )
  FROM public.subscriptions s
  JOIN public.plans p ON p.id = s.plan_id
  WHERE s.workspace_id = _workspace_id
    AND public.is_workspace_member(_workspace_id, auth.uid())
  LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.workspace_plan_snapshot(uuid) TO authenticated, service_role;

-- ============ CHANGE PLAN RPC (owner/admin only) ============
CREATE OR REPLACE FUNCTION public.change_workspace_plan(_workspace_id uuid, _plan_code text, _interval text DEFAULT 'monthly')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _plan public.plans%ROWTYPE;
  _role public.app_role;
BEGIN
  _role := public.workspace_role(_workspace_id, auth.uid());
  IF _role IS NULL OR _role NOT IN ('owner','admin') THEN
    RAISE EXCEPTION 'only owners or admins can change the plan';
  END IF;
  SELECT * INTO _plan FROM public.plans WHERE code = _plan_code AND is_public = true;
  IF _plan.id IS NULL THEN RAISE EXCEPTION 'unknown plan %', _plan_code; END IF;
  IF _interval NOT IN ('monthly','yearly') THEN RAISE EXCEPTION 'invalid interval'; END IF;

  UPDATE public.subscriptions
  SET plan_id = _plan.id,
      plan = (CASE WHEN _plan.code IN ('free','starter','pro','enterprise','trial','professional','business')
                   THEN _plan.code::public.workspace_plan ELSE plan END),
      billing_interval = _interval,
      status = (CASE WHEN _plan.trial_days > 0 THEN 'trialing' ELSE 'active' END),
      trial_ends_at = (CASE WHEN _plan.trial_days > 0 THEN now() + (_plan.trial_days || ' days')::interval ELSE NULL END),
      current_period_end = now() + CASE WHEN _interval='yearly' THEN interval '1 year' ELSE interval '1 month' END,
      cancel_at_period_end = false,
      updated_at = now()
  WHERE workspace_id = _workspace_id;

  UPDATE public.workspaces SET plan = _plan.code::public.workspace_plan, updated_at = now() WHERE id = _workspace_id;
END $$;
GRANT EXECUTE ON FUNCTION public.change_workspace_plan(uuid, text, text) TO authenticated, service_role;
