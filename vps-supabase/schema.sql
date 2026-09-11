


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "postgres";


CREATE TYPE "public"."app_role" AS ENUM (
    'owner',
    'admin',
    'member',
    'viewer'
);


ALTER TYPE "public"."app_role" OWNER TO "postgres";


CREATE TYPE "public"."conversation_channel" AS ENUM (
    'email',
    'whatsapp',
    'messenger',
    'instagram',
    'sms',
    'webchat',
    'tiktok'
);


ALTER TYPE "public"."conversation_channel" OWNER TO "postgres";


CREATE TYPE "public"."conversation_status" AS ENUM (
    'open',
    'pending',
    'resolved',
    'snoozed'
);


ALTER TYPE "public"."conversation_status" OWNER TO "postgres";


CREATE TYPE "public"."deal_status" AS ENUM (
    'open',
    'won',
    'lost'
);


ALTER TYPE "public"."deal_status" OWNER TO "postgres";


CREATE TYPE "public"."invite_status" AS ENUM (
    'pending',
    'accepted',
    'revoked'
);


ALTER TYPE "public"."invite_status" OWNER TO "postgres";


CREATE TYPE "public"."message_direction" AS ENUM (
    'inbound',
    'outbound'
);


ALTER TYPE "public"."message_direction" OWNER TO "postgres";


CREATE TYPE "public"."notification_type" AS ENUM (
    'message',
    'deal',
    'task',
    'system',
    'mention'
);


ALTER TYPE "public"."notification_type" OWNER TO "postgres";


CREATE TYPE "public"."platform_role" AS ENUM (
    'super_admin',
    'support',
    'manager',
    'finance'
);


ALTER TYPE "public"."platform_role" OWNER TO "postgres";


CREATE TYPE "public"."subscription_status" AS ENUM (
    'trialing',
    'active',
    'past_due',
    'canceled',
    'incomplete',
    'paused'
);


ALTER TYPE "public"."subscription_status" OWNER TO "postgres";


CREATE TYPE "public"."task_priority" AS ENUM (
    'low',
    'medium',
    'high',
    'urgent'
);


ALTER TYPE "public"."task_priority" OWNER TO "postgres";


CREATE TYPE "public"."task_status" AS ENUM (
    'todo',
    'in_progress',
    'done'
);


ALTER TYPE "public"."task_status" OWNER TO "postgres";


CREATE TYPE "public"."workspace_plan" AS ENUM (
    'free',
    'starter',
    'pro',
    'enterprise',
    'trial',
    'professional',
    'business'
);


ALTER TYPE "public"."workspace_plan" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_ai_cost_leaderboard"("_limit" integer DEFAULT 20) RETURNS TABLE("workspace_id" "uuid", "workspace_name" "text", "tokens" bigint, "messages" bigint, "est_cost_cents" bigint)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_ai_cost_leaderboard"("_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_delete_announcement"("_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  DELETE FROM public.platform_announcements WHERE id = _id;
END $$;


ALTER FUNCTION "public"."admin_delete_announcement"("_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_delete_coupon"("_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  DELETE FROM public.coupons WHERE id = _id;
END $$;


ALTER FUNCTION "public"."admin_delete_coupon"("_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_delete_workspace"("_workspace_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'only super admins can delete workspaces';
  END IF;
  DELETE FROM public.workspaces WHERE id = _workspace_id;
END $$;


ALTER FUNCTION "public"."admin_delete_workspace"("_workspace_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_delete_workspace_flag"("_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  DELETE FROM public.workspace_feature_flags WHERE id = _id;
END $$;


ALTER FUNCTION "public"."admin_delete_workspace_flag"("_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_get_platform_setting"("_key" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare v jsonb;
begin
  if not exists (select 1 from public.platform_admins where user_id = auth.uid()) then
    raise exception 'forbidden';
  end if;
  select value into v from public.platform_settings where key = _key;
  return coalesce(v, '{}'::jsonb);
end; $$;


ALTER FUNCTION "public"."admin_get_platform_setting"("_key" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_growth_daily"("_days" integer DEFAULT 30) RETURNS TABLE("day" "date", "new_workspaces" integer, "new_users" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_growth_daily"("_days" integer) OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."platform_announcements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "body" "text" NOT NULL,
    "level" "text" DEFAULT 'info'::"text" NOT NULL,
    "published" boolean DEFAULT true NOT NULL,
    "dismissible" boolean DEFAULT true NOT NULL,
    "starts_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ends_at" timestamp with time zone,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "platform_announcements_level_check" CHECK (("level" = ANY (ARRAY['info'::"text", 'warning'::"text", 'critical'::"text", 'success'::"text"])))
);


ALTER TABLE "public"."platform_announcements" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_announcements"() RETURNS SETOF "public"."platform_announcements"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT * FROM public.platform_announcements ORDER BY created_at DESC;
END $$;


ALTER FUNCTION "public"."admin_list_announcements"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_audit_logs"("_limit" integer DEFAULT 200, "_offset" integer DEFAULT 0) RETURNS TABLE("id" "uuid", "workspace_id" "uuid", "workspace_name" "text", "actor_id" "uuid", "actor_email" "text", "action" "text", "target" "text", "metadata" "jsonb", "created_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_list_audit_logs"("_limit" integer, "_offset" integer) OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."coupons" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code" "text" NOT NULL,
    "description" "text",
    "discount_percent" integer,
    "discount_cents" integer,
    "currency" "text" DEFAULT 'BDT'::"text",
    "duration" "text" DEFAULT 'once'::"text" NOT NULL,
    "duration_months" integer,
    "max_redemptions" integer,
    "redeemed_count" integer DEFAULT 0 NOT NULL,
    "valid_from" timestamp with time zone DEFAULT "now"(),
    "valid_until" timestamp with time zone,
    "active" boolean DEFAULT true NOT NULL,
    "applies_to_plans" "text"[] DEFAULT '{}'::"text"[],
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "coupons_check" CHECK ((("discount_percent" IS NOT NULL) OR ("discount_cents" IS NOT NULL))),
    CONSTRAINT "coupons_discount_cents_check" CHECK (("discount_cents" >= 0)),
    CONSTRAINT "coupons_discount_percent_check" CHECK ((("discount_percent" >= 1) AND ("discount_percent" <= 100))),
    CONSTRAINT "coupons_duration_check" CHECK (("duration" = ANY (ARRAY['once'::"text", 'forever'::"text", 'repeating'::"text"])))
);


ALTER TABLE "public"."coupons" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_coupons"() RETURNS SETOF "public"."coupons"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT * FROM public.coupons ORDER BY created_at DESC;
END $$;


ALTER FUNCTION "public"."admin_list_coupons"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_invoices"("_limit" integer DEFAULT 100, "_offset" integer DEFAULT 0, "_status" "text" DEFAULT NULL::"text") RETURNS TABLE("id" "uuid", "workspace_id" "uuid", "workspace_name" "text", "number" "text", "status" "text", "amount_cents" integer, "currency" "text", "created_at" timestamp with time zone, "paid_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_list_invoices"("_limit" integer, "_offset" integer, "_status" "text") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."plans" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "is_public" boolean DEFAULT true NOT NULL,
    "price_monthly_cents" integer DEFAULT 0 NOT NULL,
    "price_yearly_cents" integer DEFAULT 0 NOT NULL,
    "currency" "text" DEFAULT 'BDT'::"text" NOT NULL,
    "trial_days" integer DEFAULT 0 NOT NULL,
    "limit_team_members" integer DEFAULT 3 NOT NULL,
    "limit_ai_tokens" integer DEFAULT 0 NOT NULL,
    "limit_monthly_messages" integer DEFAULT 500 NOT NULL,
    "limit_contacts" integer DEFAULT 500 NOT NULL,
    "limit_storage_mb" integer DEFAULT 100 NOT NULL,
    "limit_kb_mb" integer DEFAULT 20 NOT NULL,
    "limit_automations" integer DEFAULT 1 NOT NULL,
    "limit_campaigns" integer DEFAULT 1 NOT NULL,
    "limit_channels" integer DEFAULT 1 NOT NULL,
    "features" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "stripe_price_id_monthly" "text",
    "stripe_price_id_yearly" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."plans" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_plans"() RETURNS SETOF "public"."plans"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT * FROM public.plans ORDER BY sort_order NULLS LAST, price_monthly_cents;
END $$;


ALTER FUNCTION "public"."admin_list_plans"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_subscriptions"("_limit" integer DEFAULT 100, "_offset" integer DEFAULT 0) RETURNS TABLE("workspace_id" "uuid", "workspace_name" "text", "plan_code" "text", "plan_name" "text", "status" "text", "billing_interval" "text", "current_period_end" timestamp with time zone, "trial_ends_at" timestamp with time zone, "mrr_cents" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."admin_list_subscriptions"("_limit" integer, "_offset" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_users"("_limit" integer DEFAULT 100, "_offset" integer DEFAULT 0, "_search" "text" DEFAULT NULL::"text") RETURNS TABLE("id" "uuid", "email" "text", "full_name" "text", "created_at" timestamp with time zone, "workspace_count" bigint, "is_platform_admin" boolean)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."admin_list_users"("_limit" integer, "_offset" integer, "_search" "text") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."workspace_feature_flags" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "flag_key" "text" NOT NULL,
    "enabled" boolean DEFAULT true NOT NULL,
    "notes" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."workspace_feature_flags" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_workspace_flags"("_workspace_id" "uuid") RETURNS SETOF "public"."workspace_feature_flags"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT * FROM public.workspace_feature_flags WHERE workspace_id = _workspace_id ORDER BY flag_key;
END $$;


ALTER FUNCTION "public"."admin_list_workspace_flags"("_workspace_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_workspaces"("_limit" integer DEFAULT 100, "_offset" integer DEFAULT 0, "_search" "text" DEFAULT NULL::"text") RETURNS TABLE("id" "uuid", "name" "text", "slug" "text", "plan" "text", "owner_id" "uuid", "owner_email" "text", "member_count" bigint, "created_at" timestamp with time zone, "subscription_status" "text")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."admin_list_workspaces"("_limit" integer, "_offset" integer, "_search" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_platform_admins"() RETURNS TABLE("id" "uuid", "user_id" "uuid", "email" "text", "full_name" "text", "role" "public"."platform_role", "created_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."admin_platform_admins"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_platform_stats"() RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."admin_platform_stats"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_refund_invoice"("_invoice_id" "uuid", "_reason" "text" DEFAULT NULL::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_refund_invoice"("_invoice_id" "uuid", "_reason" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_revenue_trend"("_months" integer DEFAULT 12) RETURNS TABLE("month" "date", "mrr_cents" bigint, "active_subs" integer, "new_subs" integer, "churned_subs" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_revenue_trend"("_months" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_set_platform_setting"("_key" "text", "_value" "jsonb", "_is_secret" boolean DEFAULT false) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not exists (select 1 from public.platform_admins where user_id = auth.uid() and role = 'super_admin') then
    raise exception 'forbidden';
  end if;
  insert into public.platform_settings(key, value, is_secret, updated_at, updated_by)
  values (_key, _value, _is_secret, now(), auth.uid())
  on conflict (key) do update
    set value = excluded.value, is_secret = excluded.is_secret,
        updated_at = now(), updated_by = auth.uid();
end; $$;


ALTER FUNCTION "public"."admin_set_platform_setting"("_key" "text", "_value" "jsonb", "_is_secret" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_set_workspace_flag"("_workspace_id" "uuid", "_flag_key" "text", "_enabled" boolean, "_notes" "text" DEFAULT NULL::"text") RETURNS "public"."workspace_feature_flags"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_set_workspace_flag"("_workspace_id" "uuid", "_flag_key" "text", "_enabled" boolean, "_notes" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_set_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text" DEFAULT 'monthly'::"text", "_status" "text" DEFAULT 'active'::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_set_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text", "_status" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_system_health"() RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_system_health"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_update_plan"("_id" "uuid", "_name" "text" DEFAULT NULL::"text", "_description" "text" DEFAULT NULL::"text", "_is_public" boolean DEFAULT NULL::boolean, "_price_monthly_cents" integer DEFAULT NULL::integer, "_price_yearly_cents" integer DEFAULT NULL::integer, "_trial_days" integer DEFAULT NULL::integer, "_limit_team_members" integer DEFAULT NULL::integer, "_limit_ai_tokens" integer DEFAULT NULL::integer, "_limit_monthly_messages" integer DEFAULT NULL::integer, "_limit_contacts" integer DEFAULT NULL::integer, "_limit_storage_mb" integer DEFAULT NULL::integer, "_limit_kb_mb" integer DEFAULT NULL::integer, "_limit_automations" integer DEFAULT NULL::integer, "_limit_campaigns" integer DEFAULT NULL::integer, "_limit_channels" integer DEFAULT NULL::integer, "_sort_order" integer DEFAULT NULL::integer) RETURNS "public"."plans"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_update_plan"("_id" "uuid", "_name" "text", "_description" "text", "_is_public" boolean, "_price_monthly_cents" integer, "_price_yearly_cents" integer, "_trial_days" integer, "_limit_team_members" integer, "_limit_ai_tokens" integer, "_limit_monthly_messages" integer, "_limit_contacts" integer, "_limit_storage_mb" integer, "_limit_kb_mb" integer, "_limit_automations" integer, "_limit_campaigns" integer, "_limit_channels" integer, "_sort_order" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_upsert_announcement"("_id" "uuid", "_title" "text", "_body" "text", "_level" "text", "_published" boolean, "_dismissible" boolean, "_ends_at" timestamp with time zone) RETURNS "public"."platform_announcements"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_upsert_announcement"("_id" "uuid", "_title" "text", "_body" "text", "_level" "text", "_published" boolean, "_dismissible" boolean, "_ends_at" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_upsert_coupon"("_id" "uuid", "_code" "text", "_description" "text", "_discount_percent" integer, "_discount_cents" integer, "_duration" "text", "_duration_months" integer, "_max_redemptions" integer, "_valid_until" timestamp with time zone, "_active" boolean, "_applies_to_plans" "text"[]) RETURNS "public"."coupons"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_upsert_coupon"("_id" "uuid", "_code" "text", "_description" "text", "_discount_percent" integer, "_discount_cents" integer, "_duration" "text", "_duration_months" integer, "_max_redemptions" integer, "_valid_until" timestamp with time zone, "_active" boolean, "_applies_to_plans" "text"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_workspace_detail"("_workspace_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  result jsonb;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  SELECT jsonb_build_object(
    'workspace', to_jsonb(w.*),
    'owner', (
      SELECT jsonb_build_object('email', p.email, 'full_name', p.full_name)
      FROM public.profiles p
      JOIN public.workspace_members wm ON wm.user_id = p.id
      WHERE wm.workspace_id = w.id AND wm.role = 'owner'
      LIMIT 1
    ),
    'subscription', (
      SELECT to_jsonb(s.*) FROM public.subscriptions s WHERE s.workspace_id = w.id LIMIT 1
    ),
    'plan', (
      SELECT jsonb_build_object('code', pl.code, 'name', pl.name, 'price_monthly_cents', pl.price_monthly_cents)
      FROM public.plans pl
      JOIN public.subscriptions s ON s.plan_id = pl.id
      WHERE s.workspace_id = w.id
      LIMIT 1
    ),
    'members', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'user_id', wm.user_id, 'role', wm.role, 'email', p.email, 'full_name', p.full_name
      ))
      FROM public.workspace_members wm
      LEFT JOIN public.profiles p ON p.id = wm.user_id
      WHERE wm.workspace_id = w.id
    ), '[]'::jsonb),
    'counts', jsonb_build_object(
      'contacts', (SELECT COUNT(*) FROM public.contacts WHERE workspace_id = w.id),
      'conversations', (SELECT COUNT(*) FROM public.conversations WHERE workspace_id = w.id),
      'messages', (SELECT COUNT(*) FROM public.messages WHERE workspace_id = w.id),
      'deals', 0,
      'agents', (SELECT COUNT(*) FROM public.ai_agents WHERE workspace_id = w.id)
    ),
    'usage', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('metric', metric, 'value', value, 'period_start', period_start))
      FROM public.usage_counters WHERE workspace_id = w.id
    ), '[]'::jsonb)
  )
  INTO result
  FROM public.workspaces w
  WHERE w.id = _workspace_id;

  RETURN result;
END;
$$;


ALTER FUNCTION "public"."admin_workspace_detail"("_workspace_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."change_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text" DEFAULT 'monthly'::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."change_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."platform_admins" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "public"."platform_role" DEFAULT 'super_admin'::"public"."platform_role" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid"
);


ALTER TABLE "public"."platform_admins" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."claim_super_admin"() RETURNS "public"."platform_admins"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."claim_super_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."configure_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid", "_chat_agents" "jsonb", "_business_hours" "jsonb", "_handoff_keywords" "text"[], "_handoff_message" "text", "_out_of_hours_message" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  selected_keys text[];
begin
  if not exists (
    select 1
    from public.workspace_members member
    where member.workspace_id = _workspace_id
      and member.user_id = auth.uid()
      and member.role in ('owner', 'admin')
  ) then
    raise exception 'Only workspace owners and admins can configure channel deployments';
  end if;

  if not exists (
    select 1
    from public.integrations integration
    where integration.id = _integration_id
      and integration.workspace_id = _workspace_id
      and integration.provider = 'webchat'
      and integration.status = 'connected'
  ) then
    raise exception 'Connected Web Chat integration not found';
  end if;

  if not exists (
    select 1
    from public.ai_agents agent
    where agent.id = _agent_id
      and agent.workspace_id = _workspace_id
      and agent.is_active = true
  ) then
    raise exception 'Activate this AI agent before deploying it';
  end if;

  if exists (
    select 1
    from public.agent_deployments deployment
    where deployment.integration_id = _integration_id
      and deployment.is_enabled = true
      and deployment.agent_id <> _agent_id
  ) then
    raise exception 'This Web Chat is deployed to another AI agent';
  end if;

  if _chat_agents is null
     or jsonb_typeof(_chat_agents) is distinct from 'array'
     or jsonb_array_length(_chat_agents) < 1
     or jsonb_array_length(_chat_agents) > 3 then
    raise exception 'Select between one and three Chat Agents';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(_chat_agents) item
    where jsonb_typeof(item) is distinct from 'object'
       or coalesce(item->>'agent_key', '') not in ('support', 'customer', 'billing')
       or length(trim(coalesce(item->>'instructions', ''))) < 1
       or length(coalesce(item->>'instructions', '')) > 4000
  ) then
    raise exception 'Every selected Chat Agent requires valid instructions';
  end if;

  if (
    select count(*) <> count(distinct item->>'agent_key')
    from jsonb_array_elements(_chat_agents) item
  ) then
    raise exception 'Duplicate Chat Agent selection';
  end if;

  if length(trim(coalesce(_handoff_message, ''))) < 1
     or length(_handoff_message) > 500
     or length(trim(coalesce(_out_of_hours_message, ''))) < 1
     or length(_out_of_hours_message) > 500
     or cardinality(coalesce(_handoff_keywords, array[]::text[])) > 20
     or exists (
       select 1 from unnest(coalesce(_handoff_keywords, array[]::text[])) keyword
       where length(trim(keyword)) < 1 or length(keyword) > 60
     ) then
    raise exception 'Invalid Web Chat availability or handoff settings';
  end if;

  select array_agg(item->>'agent_key')
  into selected_keys
  from jsonb_array_elements(_chat_agents) item;

  insert into public.agent_deployments (
    workspace_id,
    integration_id,
    agent_id,
    is_enabled,
    business_hours,
    handoff_keywords,
    handoff_message,
    out_of_hours_message
  ) values (
    _workspace_id,
    _integration_id,
    _agent_id,
    true,
    coalesce(_business_hours, '{"always":true,"tz":"UTC"}'::jsonb),
    coalesce(_handoff_keywords, array[]::text[]),
    trim(_handoff_message),
    trim(_out_of_hours_message)
  )
  on conflict (integration_id) do update
  set workspace_id = excluded.workspace_id,
      agent_id = excluded.agent_id,
      is_enabled = true,
      business_hours = excluded.business_hours,
      handoff_keywords = excluded.handoff_keywords,
      handoff_message = excluded.handoff_message,
      out_of_hours_message = excluded.out_of_hours_message,
      updated_at = now();

  insert into public.webchat_chat_agents (
    workspace_id,
    integration_id,
    agent_id,
    agent_key,
    instructions,
    is_enabled
  )
  select
    _workspace_id,
    _integration_id,
    _agent_id,
    item->>'agent_key',
    trim(item->>'instructions'),
    true
  from jsonb_array_elements(_chat_agents) item
  on conflict (integration_id, agent_key) do update
  set workspace_id = excluded.workspace_id,
      agent_id = excluded.agent_id,
      instructions = excluded.instructions,
      is_enabled = true,
      updated_at = now();

  delete from public.webchat_chat_agents profile
  where profile.integration_id = _integration_id
    and profile.workspace_id = _workspace_id
    and not (profile.agent_key = any(selected_keys));
end;
$$;


ALTER FUNCTION "public"."configure_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid", "_chat_agents" "jsonb", "_business_hours" "jsonb", "_handoff_keywords" "text"[], "_handoff_message" "text", "_out_of_hours_message" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."disable_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not exists (
    select 1
    from public.workspace_members member
    where member.workspace_id = _workspace_id
      and member.user_id = auth.uid()
      and member.role in ('owner', 'admin')
  ) then
    raise exception 'Only workspace owners and admins can configure channel deployments';
  end if;

  if not exists (
    select 1
    from public.agent_deployments deployment
    where deployment.integration_id = _integration_id
      and deployment.workspace_id = _workspace_id
      and deployment.agent_id = _agent_id
  ) then
    raise exception 'Web Chat deployment not found for this AI agent';
  end if;

  update public.agent_deployments
  set is_enabled = false,
      updated_at = now()
  where integration_id = _integration_id
    and workspace_id = _workspace_id
    and agent_id = _agent_id;

  update public.webchat_chat_agents
  set is_enabled = false,
      updated_at = now()
  where integration_id = _integration_id
    and workspace_id = _workspace_id
    and agent_id = _agent_id;
end;
$$;


ALTER FUNCTION "public"."disable_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."enroll_in_journey"("_workspace_id" "uuid", "_journey_id" "uuid", "_email" "text", "_contact_id" "uuid" DEFAULT NULL::"uuid", "_metadata" "jsonb" DEFAULT '{}'::"jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."enroll_in_journey"("_workspace_id" "uuid", "_journey_id" "uuid", "_email" "text", "_contact_id" "uuid", "_metadata" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."grant_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role" DEFAULT 'support'::"public"."platform_role") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'only super admins can grant platform roles';
  END IF;
  INSERT INTO public.platform_admins (user_id, role, created_by)
  VALUES (_user_id, _role, auth.uid())
  ON CONFLICT (user_id, role) DO NOTHING;
END $$;


ALTER FUNCTION "public"."grant_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  ws_id uuid;
  ws_slug text;
  display_name text;
  trial_plan_id uuid;
begin
  display_name := coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1));

  insert into public.profiles (id, email, full_name, avatar_url)
  values (new.id, new.email, display_name, new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;

  ws_slug := lower(regexp_replace(split_part(new.email, '@', 1), '[^a-z0-9]+', '-', 'g'))
             || '-' || substr(replace(new.id::text, '-', ''), 1, 6);

  insert into public.workspaces (name, slug, owner_id, plan)
  values (display_name || '''s Workspace', ws_slug, new.id, 'trial')
  returning id into ws_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (ws_id, new.id, 'owner');

  select id into trial_plan_id from public.plans where code = 'trial' limit 1;
  if trial_plan_id is null then
    select id into trial_plan_id from public.plans order by sort_order asc nulls last limit 1;
  end if;

  insert into public.subscriptions (workspace_id, plan_id, plan, status, trial_ends_at, current_period_end)
  values (ws_id, trial_plan_id, 'trial', 'trialing', now() + interval '14 days', now() + interval '14 days');

  insert into public.saved_replies (workspace_id, shortcut, body) values
    (ws_id, '/greet', 'Hi there! Thanks for reaching out to us. How can I help you today?'),
    (ws_id, '/pricing', 'You can find our current pricing on the Billing page. Happy to walk you through the best plan for your team.'),
    (ws_id, '/thanks', 'Thanks so much — really appreciate you taking the time. Let me know if anything else comes up!');

  return new;
end; $$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."increment_usage"("_workspace_id" "uuid", "_metric" "text", "_delta" bigint DEFAULT 1, "_metadata" "jsonb" DEFAULT '{}'::"jsonb") RETURNS bigint
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."increment_usage"("_workspace_id" "uuid", "_metric" "text", "_delta" bigint, "_metadata" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."insert_webchat_ai_reply_if_enabled"("_workspace_id" "uuid", "_conversation_id" "uuid", "_body" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  reply_id uuid;
begin
  perform 1
  from public.conversations conversation
  where conversation.id = _conversation_id
    and conversation.workspace_id = _workspace_id
    and conversation.channel = 'webchat'
    and conversation.ai_reply_enabled = true
    and conversation.closed_at is null
  for update;

  if not found then
    return null;
  end if;

  insert into public.messages (
    workspace_id,
    conversation_id,
    direction,
    body,
    delivery_status,
    is_ai
  ) values (
    _workspace_id,
    _conversation_id,
    'outbound',
    _body,
    'sent',
    true
  )
  returning id into reply_id;

  update public.conversations
  set last_message_at = now()
  where id = _conversation_id;

  return reply_id;
end;
$$;


ALTER FUNCTION "public"."insert_webchat_ai_reply_if_enabled"("_workspace_id" "uuid", "_conversation_id" "uuid", "_body" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role" DEFAULT NULL::"public"."platform_role") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.platform_admins
    WHERE user_id = _user_id
      AND (_role IS NULL OR role = _role)
  );
$$;


ALTER FUNCTION "public"."is_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_workspace_member"("_workspace_id" "uuid", "_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = _workspace_id and user_id = _user_id
  );
$$;


ALTER FUNCTION "public"."is_workspace_member"("_workspace_id" "uuid", "_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_agent_knowledge"("_agent_id" "uuid", "_query" "text", "_limit" integer DEFAULT 5) RETURNS TABLE("id" "uuid", "source_id" "uuid", "content" "text", "similarity" double precision)
    LANGUAGE "sql" STABLE
    AS $$
  select
    kc.id,
    kc.source_id,
    kc.content,
    1 - (kc.embedding <=> (_query::vector(768))) as similarity
  from public.knowledge_chunks kc
  join public.agent_knowledge_sources aks on aks.source_id = kc.source_id
  where aks.agent_id = _agent_id
  order by kc.embedding <=> (_query::vector(768))
  limit _limit;
$$;


ALTER FUNCTION "public"."match_agent_knowledge"("_agent_id" "uuid", "_query" "text", "_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_agent_knowledge"("_agent_id" "uuid", "_query" "public"."vector", "_limit" integer DEFAULT 5) RETURNS TABLE("id" "uuid", "source_id" "uuid", "content" "text", "similarity" double precision)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  select c.id, c.source_id, c.content, 1 - (c.embedding <=> _query) as similarity
  from public.knowledge_chunks c
  where c.source_id in (select source_id from public.agent_knowledge_sources where agent_id = _agent_id)
  order by c.embedding <=> _query
  limit _limit
$$;


ALTER FUNCTION "public"."match_agent_knowledge"("_agent_id" "uuid", "_query" "public"."vector", "_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_contacts_for_segment"("_workspace_id" "uuid", "_segment" "jsonb") RETURNS TABLE("id" "uuid", "email" "text", "phone" "text", "full_name" "text")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  _tags TEXT[];
  _exclude_tags TEXT[];
  _min_score INT;
  _max_score INT;
  _has_email BOOLEAN;
  _has_phone BOOLEAN;
  _search TEXT;
  _business_unit TEXT;
  _created_after TIMESTAMPTZ;
  _created_before TIMESTAMPTZ;
BEGIN
  IF NOT public.is_workspace_member(_workspace_id, auth.uid())
     AND NOT (auth.role() = 'service_role') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  _tags := COALESCE(ARRAY(SELECT jsonb_array_elements_text(_segment->'tags')), '{}');
  _exclude_tags := COALESCE(ARRAY(SELECT jsonb_array_elements_text(_segment->'exclude_tags')), '{}');
  _min_score := COALESCE((_segment->>'min_score')::INT, 0);
  _max_score := NULLIF(_segment->>'max_score','')::INT;
  _has_email := COALESCE((_segment->>'has_email')::BOOLEAN, false);
  _has_phone := COALESCE((_segment->>'has_phone')::BOOLEAN, false);
  _search := NULLIF(TRIM(_segment->>'search'), '');
  _business_unit := NULLIF(TRIM(_segment->>'business_unit'), '');
  _created_after := NULLIF(_segment->>'created_after','')::TIMESTAMPTZ;
  _created_before := NULLIF(_segment->>'created_before','')::TIMESTAMPTZ;

  RETURN QUERY
  SELECT c.id, c.email, c.phone, c.full_name
  FROM public.contacts c
  WHERE c.workspace_id = _workspace_id
    AND (array_length(_tags,1) IS NULL OR c.tags && _tags)
    AND (array_length(_exclude_tags,1) IS NULL OR NOT (c.tags && _exclude_tags))
    AND COALESCE(c.lead_score,0) >= _min_score
    AND (_max_score IS NULL OR COALESCE(c.lead_score,0) <= _max_score)
    AND (NOT _has_email OR (c.email IS NOT NULL AND c.email <> ''))
    AND (NOT _has_phone OR (c.phone IS NOT NULL AND c.phone <> ''))
    AND (_business_unit IS NULL OR c.business_unit = _business_unit)
    AND (_created_after IS NULL OR c.created_at >= _created_after)
    AND (_created_before IS NULL OR c.created_at <= _created_before)
    AND (_search IS NULL OR
         c.full_name ILIKE '%'||_search||'%' OR
         COALESCE(c.email,'') ILIKE '%'||_search||'%' OR
         COALESCE(c.phone,'') ILIKE '%'||_search||'%');
END;
$$;


ALTER FUNCTION "public"."match_contacts_for_segment"("_workspace_id" "uuid", "_segment" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_workspace_knowledge"("_workspace_id" "uuid", "_query" "text", "_limit" integer DEFAULT 5) RETURNS TABLE("id" "uuid", "source_id" "uuid", "content" "text", "similarity" double precision)
    LANGUAGE "sql" STABLE
    AS $$
  select
    kc.id,
    kc.source_id,
    kc.content,
    1 - (kc.embedding <=> (_query::vector(768))) as similarity
  from public.knowledge_chunks kc
  where kc.workspace_id = _workspace_id
  order by kc.embedding <=> (_query::vector(768))
  limit _limit;
$$;


ALTER FUNCTION "public"."match_workspace_knowledge"("_workspace_id" "uuid", "_query" "text", "_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_workspace_knowledge"("_workspace_id" "uuid", "_query" "public"."vector", "_limit" integer DEFAULT 5) RETURNS TABLE("id" "uuid", "source_id" "uuid", "content" "text", "similarity" double precision)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  select c.id, c.source_id, c.content, 1 - (c.embedding <=> _query) as similarity
  from public.knowledge_chunks c
  where c.workspace_id = _workspace_id
  order by c.embedding <=> _query
  limit _limit
$$;


ALTER FUNCTION "public"."match_workspace_knowledge"("_workspace_id" "uuid", "_query" "public"."vector", "_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."recount_segment"("_segment_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE _ws uuid; _filter jsonb; _n int;
BEGIN
  SELECT workspace_id, filter INTO _ws, _filter FROM public.contact_segments WHERE id = _segment_id;
  IF _ws IS NULL THEN RETURN 0; END IF;
  IF NOT public.is_workspace_member(_ws, auth.uid()) AND NOT (auth.role() = 'service_role') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  SELECT COUNT(*) INTO _n FROM public.match_contacts_for_segment(_ws, _filter);
  UPDATE public.contact_segments SET contact_count = _n, last_synced_at = now() WHERE id = _segment_id;
  RETURN _n;
END; $$;


ALTER FUNCTION "public"."recount_segment"("_segment_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."revoke_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."revoke_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."shares_workspace_with"("_a" "uuid", "_b" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members m1
    JOIN public.workspace_members m2 ON m1.workspace_id = m2.workspace_id
    WHERE m1.user_id = _a AND m2.user_id = _b
  );
$$;


ALTER FUNCTION "public"."shares_workspace_with"("_a" "uuid", "_b" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_segment_journeys"("_limit_journeys" integer DEFAULT 20) RETURNS TABLE("journey_id" "uuid", "enrolled" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  j RECORD;
  seg RECORD;
  new_count INT;
BEGIN
  FOR j IN
    SELECT ej.id, ej.workspace_id, ej.trigger_config
    FROM public.email_journeys ej
    WHERE ej.status = 'active'
      AND ej.trigger_type = 'segment'
      AND (ej.trigger_config->>'segment_id') IS NOT NULL
    ORDER BY ej.updated_at DESC
    LIMIT _limit_journeys
  LOOP
    SELECT * INTO seg FROM public.contact_segments
      WHERE id = (j.trigger_config->>'segment_id')::uuid
        AND workspace_id = j.workspace_id;
    IF NOT FOUND THEN CONTINUE; END IF;

    WITH matched AS (
      SELECT c.id, LOWER(c.email) AS email, c.full_name
      FROM public.contacts c
      WHERE c.workspace_id = j.workspace_id
        AND c.email IS NOT NULL AND c.email <> ''
        -- reuse filter fields inline (keep parity with matcher)
        AND (COALESCE(ARRAY(SELECT jsonb_array_elements_text(seg.filter->'tags')),'{}') = '{}'
             OR c.tags && ARRAY(SELECT jsonb_array_elements_text(seg.filter->'tags')))
        AND (COALESCE(ARRAY(SELECT jsonb_array_elements_text(seg.filter->'exclude_tags')),'{}') = '{}'
             OR NOT (c.tags && ARRAY(SELECT jsonb_array_elements_text(seg.filter->'exclude_tags'))))
        AND COALESCE(c.lead_score,0) >= COALESCE((seg.filter->>'min_score')::int,0)
    ), inserted AS (
      INSERT INTO public.journey_enrollments
        (workspace_id, journey_id, contact_id, recipient_email, next_run_at, metadata)
      SELECT j.workspace_id, j.id, m.id, m.email,
             now() + make_interval(mins => COALESCE(
               (SELECT MIN(delay_minutes) FROM public.journey_steps WHERE journey_id = j.id AND step_order = 0),
               0)),
             jsonb_build_object('source','segment','segment_id', seg.id, 'name', m.full_name)
      FROM matched m
      ON CONFLICT (journey_id, recipient_email) DO NOTHING
      RETURNING 1
    )
    SELECT COUNT(*)::int INTO new_count FROM inserted;

    IF new_count > 0 THEN
      UPDATE public.email_journeys SET enrolled_count = enrolled_count + new_count WHERE id = j.id;
    END IF;

    -- refresh segment stats
    UPDATE public.contact_segments
       SET last_synced_at = now(),
           contact_count = (SELECT COUNT(*) FROM public.contacts c WHERE c.workspace_id = seg.workspace_id AND c.email IS NOT NULL)
     WHERE id = seg.id;

    journey_id := j.id;
    enrolled := new_count;
    RETURN NEXT;
  END LOOP;
  RETURN;
END; $$;


ALTER FUNCTION "public"."sync_segment_journeys"("_limit_journeys" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_webchat_conversation_lifecycle"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
begin
  if new.channel = 'webchat' and new.status = 'resolved' then
    new.ai_reply_enabled := false;
    new.closed_at := coalesce(new.closed_at, now());
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."sync_webchat_conversation_lifecycle"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_conversation_selected_agent_scope"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if new.selected_agent_id is not null and not exists (
    select 1 from public.ai_agents agent
    where agent.id = new.selected_agent_id
      and agent.workspace_id = new.workspace_id
  ) then
    raise exception 'Selected AI agent must belong to the conversation workspace';
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."validate_conversation_selected_agent_scope"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_webchat_chat_agent_scope"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not exists (
    select 1
    from public.integrations integration
    where integration.id = new.integration_id
      and integration.workspace_id = new.workspace_id
      and integration.provider = 'webchat'
  ) then
    raise exception 'Web Chat integration must belong to the workspace';
  end if;

  if not exists (
    select 1
    from public.ai_agents agent
    where agent.id = new.agent_id
      and agent.workspace_id = new.workspace_id
      and agent.is_active = true
  ) then
    raise exception 'An active AI agent from this workspace is required';
  end if;

  if not exists (
    select 1
    from public.agent_deployments deployment
    where deployment.integration_id = new.integration_id
      and deployment.workspace_id = new.workspace_id
      and deployment.agent_id = new.agent_id
  ) then
    raise exception 'The AI agent must own this Web Chat deployment';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."validate_webchat_chat_agent_scope"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."workspace_plan_snapshot"("_workspace_id" "uuid") RETURNS TABLE("plan_id" "uuid", "plan_code" "text", "plan_name" "text", "status" "public"."subscription_status", "trial_ends_at" timestamp with time zone, "current_period_end" timestamp with time zone, "cancel_at_period_end" boolean, "limits" "jsonb")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."workspace_plan_snapshot"("_workspace_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."workspace_role"("_workspace_id" "uuid", "_user_id" "uuid") RETURNS "public"."app_role"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select role from public.workspace_members
  where workspace_id = _workspace_id and user_id = _user_id limit 1;
$$;


ALTER FUNCTION "public"."workspace_role"("_workspace_id" "uuid", "_user_id" "uuid") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."activities" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "actor_id" "uuid",
    "entity_type" "text" NOT NULL,
    "entity_id" "uuid",
    "action" "text" NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."activities" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."agent_deployments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "agent_id" "uuid" NOT NULL,
    "integration_id" "uuid" NOT NULL,
    "is_enabled" boolean DEFAULT true NOT NULL,
    "business_hours" "jsonb" DEFAULT '{"tz": "UTC", "always": true}'::"jsonb" NOT NULL,
    "handoff_keywords" "text"[] DEFAULT ARRAY['human'::"text", 'agent'::"text", 'representative'::"text", 'operator'::"text"] NOT NULL,
    "handoff_message" "text" DEFAULT 'A human teammate will take it from here — hang tight!'::"text" NOT NULL,
    "out_of_hours_message" "text" DEFAULT 'Thanks for reaching out! We''re currently offline and will reply during business hours.'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."agent_deployments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."agent_knowledge_sources" (
    "agent_id" "uuid" NOT NULL,
    "source_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."agent_knowledge_sources" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."ai_agents" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "role" "text",
    "model" "text" DEFAULT 'google/gemini-2.5-flash'::"text" NOT NULL,
    "temperature" numeric(3,2) DEFAULT 0.7 NOT NULL,
    "system_prompt" "text" DEFAULT 'You are a helpful assistant.'::"text" NOT NULL,
    "memory_enabled" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "description" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "tools" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL
);


ALTER TABLE "public"."ai_agents" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."api_keys" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "prefix" "text" NOT NULL,
    "last_used_at" timestamp with time zone,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "revoked_at" timestamp with time zone
);


ALTER TABLE "public"."api_keys" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."assignment_rules" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "priority" integer DEFAULT 100 NOT NULL,
    "is_enabled" boolean DEFAULT true NOT NULL,
    "match_all" boolean DEFAULT false NOT NULL,
    "keywords" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "contact_tags" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "business_unit" "text",
    "channels" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "assignee_id" "uuid",
    "queue_tag" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."assignment_rules" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."audit_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "actor_id" "uuid",
    "action" "text" NOT NULL,
    "target" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."audit_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."automation_queue" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "automation_id" "uuid" NOT NULL,
    "run_id" "uuid",
    "resume_node_id" "text",
    "resume_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "context" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "last_error" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."automation_queue" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."automation_runs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "automation_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'success'::"text" NOT NULL,
    "trigger_source" "text",
    "duration_ms" integer DEFAULT 0 NOT NULL,
    "context" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "error" "text",
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "resume_node_id" "text",
    "next_resume_at" timestamp with time zone,
    "dedup_key" "text",
    "attempt" integer DEFAULT 1 NOT NULL
);


ALTER TABLE "public"."automation_runs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."automation_versions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "automation_id" "uuid" NOT NULL,
    "version" integer NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "graph" "jsonb" NOT NULL,
    "trigger_type" "text",
    "trigger_filter" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "published_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."automation_versions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."automation_webhooks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "automation_id" "uuid" NOT NULL,
    "slug" "text" NOT NULL,
    "secret" "text" NOT NULL,
    "label" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "last_triggered_at" timestamp with time zone,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."automation_webhooks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."automations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "graph" "jsonb" DEFAULT '{"edges": [], "nodes": []}'::"jsonb" NOT NULL,
    "runs" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "trigger_type" "text",
    "last_run_at" timestamp with time zone,
    "updated_by" "uuid",
    "trigger_filter" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "dedup_key_template" "text",
    "retry_policy" "jsonb" DEFAULT '{"backoff_ms": 2000, "max_attempts": 3}'::"jsonb" NOT NULL,
    "max_runs_per_hour" integer DEFAULT 0 NOT NULL,
    "published_graph" "jsonb",
    "published_at" timestamp with time zone,
    "published_version" integer DEFAULT 0 NOT NULL
);


ALTER TABLE "public"."automations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."campaign_recipients" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "campaign_id" "uuid" NOT NULL,
    "contact_id" "uuid",
    "recipient_email" "text",
    "recipient_phone" "text",
    "status" "text" DEFAULT 'queued'::"text" NOT NULL,
    "error" "text",
    "provider_message_id" "text",
    "sent_at" timestamp with time zone,
    "delivered_at" timestamp with time zone,
    "opened_at" timestamp with time zone,
    "clicked_at" timestamp with time zone,
    "bounced_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "last_attempt_at" timestamp with time zone,
    "dlq_at" timestamp with time zone
);


ALTER TABLE "public"."campaign_recipients" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."campaign_templates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "category" "text" DEFAULT 'general'::"text" NOT NULL,
    "channel" "text" DEFAULT 'email'::"text" NOT NULL,
    "subject" "text",
    "preview_text" "text",
    "body_html" "text",
    "body_text" "text",
    "thumbnail_gradient" "text" DEFAULT 'from-primary/20 to-primary/5'::"text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."campaign_templates" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."campaigns" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "channel" "text" DEFAULT 'email'::"text" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "audience_size" integer DEFAULT 0 NOT NULL,
    "sent_count" integer DEFAULT 0 NOT NULL,
    "open_rate" numeric(5,2) DEFAULT 0 NOT NULL,
    "click_rate" numeric(5,2) DEFAULT 0 NOT NULL,
    "scheduled_for" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "subject" "text",
    "preview_text" "text",
    "body_html" "text",
    "body_text" "text",
    "from_name" "text",
    "from_email" "text",
    "reply_to" "text",
    "segment" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "template_id" "uuid",
    "sent_at" timestamp with time zone,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "delivered_count" integer DEFAULT 0 NOT NULL,
    "opened_count" integer DEFAULT 0 NOT NULL,
    "clicked_count" integer DEFAULT 0 NOT NULL,
    "failed_count" integer DEFAULT 0 NOT NULL,
    "provider_used" "text"
);


ALTER TABLE "public"."campaigns" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."companies" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "domain" "text",
    "industry" "text",
    "size" "text",
    "website" "text",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."companies" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."contact_segments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "filter" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "contact_count" integer DEFAULT 0 NOT NULL,
    "last_synced_at" timestamp with time zone,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."contact_segments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."contacts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "company_id" "uuid",
    "full_name" "text" NOT NULL,
    "email" "text",
    "phone" "text",
    "avatar_url" "text",
    "tags" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "lead_score" integer DEFAULT 0 NOT NULL,
    "notes" "text",
    "custom_fields" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "owner_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "business_unit" "text"
);


ALTER TABLE "public"."contacts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."conversations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "contact_id" "uuid",
    "channel" "public"."conversation_channel" DEFAULT 'webchat'::"public"."conversation_channel" NOT NULL,
    "subject" "text",
    "status" "public"."conversation_status" DEFAULT 'open'::"public"."conversation_status" NOT NULL,
    "assignee_id" "uuid",
    "tags" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "last_message_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "unread_count" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "integration_id" "uuid",
    "external_thread_id" "text",
    "selected_agent_id" "uuid",
    "selected_agent_name" "text",
    "selected_chat_agent_key" "text",
    "selected_chat_agent_name" "text",
    "ai_reply_enabled" boolean DEFAULT true NOT NULL,
    "closed_at" timestamp with time zone,
    CONSTRAINT "conversations_selected_chat_agent_key_check" CHECK ((("selected_chat_agent_key" IS NULL) OR ("selected_chat_agent_key" = ANY (ARRAY['support'::"text", 'customer'::"text", 'billing'::"text"]))))
);

ALTER TABLE ONLY "public"."conversations" REPLICA IDENTITY FULL;


ALTER TABLE "public"."conversations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."email_journeys" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "trigger_type" "text" DEFAULT 'manual'::"text" NOT NULL,
    "trigger_config" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "from_name" "text",
    "from_email" "text",
    "reply_to" "text",
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "enrolled_count" integer DEFAULT 0 NOT NULL,
    "completed_count" integer DEFAULT 0 NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."email_journeys" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."email_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "provider" "text" DEFAULT 'lovable'::"text" NOT NULL,
    "from_name" "text",
    "from_email" "text",
    "domain" "text",
    "reply_to" "text",
    "verified" boolean DEFAULT false NOT NULL,
    "spf_ok" boolean DEFAULT false NOT NULL,
    "dkim_ok" boolean DEFAULT false NOT NULL,
    "mx_ok" boolean DEFAULT false NOT NULL,
    "last_check_error" "text",
    "last_checked_at" timestamp with time zone,
    "verified_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "dmarc_ok" boolean DEFAULT false NOT NULL,
    "dkim_selector" "text"
);


ALTER TABLE "public"."email_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."email_suppressions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "reason" "text" DEFAULT 'unsubscribed'::"text" NOT NULL,
    "source" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."email_suppressions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."integrations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "provider" "text" NOT NULL,
    "status" "text" DEFAULT 'disconnected'::"text" NOT NULL,
    "credentials" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "webhook_verify_token" "text" DEFAULT "encode"("extensions"."gen_random_bytes"(24), 'hex'::"text") NOT NULL,
    "external_account_id" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "last_error" "text",
    "connected_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "integrations_provider_check" CHECK (("provider" = ANY (ARRAY['whatsapp'::"text", 'messenger'::"text", 'instagram'::"text", 'tiktok'::"text", 'email'::"text", 'sms'::"text", 'webchat'::"text", 'meta'::"text"]))),
    CONSTRAINT "integrations_status_check" CHECK (("status" = ANY (ARRAY['disconnected'::"text", 'connected'::"text", 'error'::"text"])))
);


ALTER TABLE "public"."integrations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."invitations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "role" "public"."app_role" DEFAULT 'member'::"public"."app_role" NOT NULL,
    "status" "public"."invite_status" DEFAULT 'pending'::"public"."invite_status" NOT NULL,
    "invited_by" "uuid",
    "token" "text" DEFAULT "encode"("extensions"."gen_random_bytes"(24), 'hex'::"text") NOT NULL,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '14 days'::interval) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."invitations" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."invoice_number_seq"
    START WITH 1000
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."invoice_number_seq" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."invoices" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "session_id" "uuid",
    "number" "text" NOT NULL,
    "gateway" "text" DEFAULT 'sslcommerz'::"text" NOT NULL,
    "gateway_tran_id" "text",
    "gateway_bank_tran_id" "text",
    "amount_cents" integer NOT NULL,
    "currency" "text" DEFAULT 'BDT'::"text" NOT NULL,
    "status" "text" DEFAULT 'paid'::"text" NOT NULL,
    "plan_code" "text",
    "billing_interval" "text",
    "card_type" "text",
    "card_issuer" "text",
    "hosted_invoice_url" "text",
    "paid_at" timestamp with time zone,
    "raw_payload" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "refunded_at" timestamp with time zone,
    "refund_reason" "text"
);


ALTER TABLE "public"."invoices" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."journey_enrollments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "journey_id" "uuid" NOT NULL,
    "contact_id" "uuid",
    "recipient_email" "text" NOT NULL,
    "current_step" integer DEFAULT 0 NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "next_run_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_step_sent_at" timestamp with time zone,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "enrolled_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "completed_at" timestamp with time zone
);


ALTER TABLE "public"."journey_enrollments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."journey_steps" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "journey_id" "uuid" NOT NULL,
    "step_order" integer NOT NULL,
    "step_type" "text" DEFAULT 'email'::"text" NOT NULL,
    "delay_minutes" integer DEFAULT 0 NOT NULL,
    "subject" "text",
    "body_html" "text",
    "body_text" "text",
    "condition" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."journey_steps" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."knowledge_chunks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "source_id" "uuid" NOT NULL,
    "ord" integer DEFAULT 0 NOT NULL,
    "content" "text" NOT NULL,
    "embedding" "public"."vector"(768) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."knowledge_chunks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."knowledge_sources" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "kind" "text" DEFAULT 'document'::"text" NOT NULL,
    "url" "text",
    "content" "text",
    "status" "text" DEFAULT 'ready'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "chunk_count" integer DEFAULT 0 NOT NULL,
    "size_bytes" integer DEFAULT 0 NOT NULL,
    "error" "text"
);


ALTER TABLE "public"."knowledge_sources" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "conversation_id" "uuid" NOT NULL,
    "direction" "public"."message_direction" NOT NULL,
    "sender_id" "uuid",
    "body" "text" NOT NULL,
    "is_ai" boolean DEFAULT false NOT NULL,
    "attachments" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "external_message_id" "text",
    "delivery_status" "text" DEFAULT 'sent'::"text" NOT NULL
);

ALTER TABLE ONLY "public"."messages" REPLICA IDENTITY FULL;


ALTER TABLE "public"."messages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "type" "public"."notification_type" DEFAULT 'system'::"public"."notification_type" NOT NULL,
    "title" "text" NOT NULL,
    "body" "text",
    "link" "text",
    "read_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."notifications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."orders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "contact_id" "uuid",
    "order_number" "text" NOT NULL,
    "total" numeric(12,2) DEFAULT 0 NOT NULL,
    "currency" "text" DEFAULT 'USD'::"text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "items" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."orders" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."payment_sessions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "user_id" "uuid",
    "gateway" "text" DEFAULT 'sslcommerz'::"text" NOT NULL,
    "tran_id" "text" NOT NULL,
    "plan_code" "text" NOT NULL,
    "billing_interval" "text" DEFAULT 'monthly'::"text" NOT NULL,
    "amount_cents" integer NOT NULL,
    "currency" "text" DEFAULT 'BDT'::"text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "gateway_session_key" "text",
    "gateway_url" "text",
    "raw_response" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."payment_sessions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."platform_settings" (
    "key" "text" NOT NULL,
    "value" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "is_secret" boolean DEFAULT false NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid"
);


ALTER TABLE "public"."platform_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."products" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "sku" "text",
    "price" numeric(12,2) DEFAULT 0 NOT NULL,
    "currency" "text" DEFAULT 'USD'::"text" NOT NULL,
    "stock" integer DEFAULT 0 NOT NULL,
    "description" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."products" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "full_name" "text",
    "avatar_url" "text",
    "phone" "text",
    "title" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."saved_replies" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "shortcut" "text" NOT NULL,
    "body" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."saved_replies" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "plan" "public"."workspace_plan" DEFAULT 'free'::"public"."workspace_plan" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "current_period_end" timestamp with time zone,
    "seats" integer DEFAULT 1 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "plan_id" "uuid" NOT NULL,
    "billing_interval" "text" DEFAULT 'monthly'::"text" NOT NULL,
    "trial_ends_at" timestamp with time zone,
    "cancel_at_period_end" boolean DEFAULT false NOT NULL,
    "provider" "text",
    "provider_customer_id" "text",
    "provider_subscription_id" "text",
    "canceled_at" timestamp with time zone
);


ALTER TABLE "public"."subscriptions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tasks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "status" "public"."task_status" DEFAULT 'todo'::"public"."task_status" NOT NULL,
    "priority" "public"."task_priority" DEFAULT 'medium'::"public"."task_priority" NOT NULL,
    "due_date" timestamp with time zone,
    "assignee_id" "uuid",
    "contact_id" "uuid",
    "deal_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."tasks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."usage_counters" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "metric" "text" NOT NULL,
    "period_start" "date" NOT NULL,
    "value" bigint DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."usage_counters" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."usage_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "metric" "text" NOT NULL,
    "delta" bigint NOT NULL,
    "actor_id" "uuid",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."usage_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."webchat_chat_agents" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "integration_id" "uuid" NOT NULL,
    "agent_id" "uuid" NOT NULL,
    "agent_key" "text" NOT NULL,
    "instructions" "text" NOT NULL,
    "is_enabled" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "webchat_chat_agents_agent_key_check" CHECK (("agent_key" = ANY (ARRAY['support'::"text", 'customer'::"text", 'billing'::"text"]))),
    CONSTRAINT "webchat_chat_agents_instructions_check" CHECK ((("length"(TRIM(BOTH FROM "instructions")) >= 1) AND ("length"(TRIM(BOTH FROM "instructions")) <= 4000)))
);


ALTER TABLE "public"."webchat_chat_agents" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."webhook_deliveries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "automation_id" "uuid",
    "webhook_id" "uuid",
    "direction" "text" NOT NULL,
    "target_url" "text",
    "status" "text" NOT NULL,
    "status_code" integer,
    "signature_valid" boolean,
    "duration_ms" integer DEFAULT 0 NOT NULL,
    "request_preview" "text",
    "response_preview" "text",
    "error" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "webhook_deliveries_direction_check" CHECK (("direction" = ANY (ARRAY['inbound'::"text", 'outbound'::"text"])))
);


ALTER TABLE "public"."webhook_deliveries" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."workspace_email_senders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "from_name" "text" NOT NULL,
    "from_email" "text" NOT NULL,
    "reply_to" "text",
    "verification_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "provider_identity_id" "text",
    "is_default" boolean DEFAULT false NOT NULL,
    "last_verified_at" timestamp with time zone,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "provider" "text"
);


ALTER TABLE "public"."workspace_email_senders" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."workspace_members" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "public"."app_role" DEFAULT 'member'::"public"."app_role" NOT NULL,
    "department" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."workspace_members" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."workspaces" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "logo_url" "text",
    "plan" "public"."workspace_plan" DEFAULT 'free'::"public"."workspace_plan" NOT NULL,
    "owner_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "company_legal_name" "text",
    "mailing_address_line1" "text",
    "mailing_address_line2" "text",
    "mailing_city" "text",
    "mailing_state" "text",
    "mailing_postal_code" "text",
    "mailing_country" "text"
);


ALTER TABLE "public"."workspaces" OWNER TO "postgres";


ALTER TABLE ONLY "public"."activities"
    ADD CONSTRAINT "activities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."agent_deployments"
    ADD CONSTRAINT "agent_deployments_integration_id_key" UNIQUE ("integration_id");



ALTER TABLE ONLY "public"."agent_deployments"
    ADD CONSTRAINT "agent_deployments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."agent_knowledge_sources"
    ADD CONSTRAINT "agent_knowledge_sources_pkey" PRIMARY KEY ("agent_id", "source_id");



ALTER TABLE ONLY "public"."ai_agents"
    ADD CONSTRAINT "ai_agents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."api_keys"
    ADD CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."assignment_rules"
    ADD CONSTRAINT "assignment_rules_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."automation_queue"
    ADD CONSTRAINT "automation_queue_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."automation_runs"
    ADD CONSTRAINT "automation_runs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."automation_versions"
    ADD CONSTRAINT "automation_versions_automation_id_version_key" UNIQUE ("automation_id", "version");



ALTER TABLE ONLY "public"."automation_versions"
    ADD CONSTRAINT "automation_versions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."automation_webhooks"
    ADD CONSTRAINT "automation_webhooks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."automation_webhooks"
    ADD CONSTRAINT "automation_webhooks_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."automations"
    ADD CONSTRAINT "automations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."campaign_recipients"
    ADD CONSTRAINT "campaign_recipients_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."campaign_templates"
    ADD CONSTRAINT "campaign_templates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."companies"
    ADD CONSTRAINT "companies_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contact_segments"
    ADD CONSTRAINT "contact_segments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contacts"
    ADD CONSTRAINT "contacts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."conversations"
    ADD CONSTRAINT "conversations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."coupons"
    ADD CONSTRAINT "coupons_code_key" UNIQUE ("code");



ALTER TABLE ONLY "public"."coupons"
    ADD CONSTRAINT "coupons_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."email_journeys"
    ADD CONSTRAINT "email_journeys_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."email_settings"
    ADD CONSTRAINT "email_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."email_settings"
    ADD CONSTRAINT "email_settings_workspace_id_key" UNIQUE ("workspace_id");



ALTER TABLE ONLY "public"."email_suppressions"
    ADD CONSTRAINT "email_suppressions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."email_suppressions"
    ADD CONSTRAINT "email_suppressions_workspace_id_email_key" UNIQUE ("workspace_id", "email");



ALTER TABLE ONLY "public"."integrations"
    ADD CONSTRAINT "integrations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."integrations"
    ADD CONSTRAINT "integrations_workspace_id_provider_key" UNIQUE ("workspace_id", "provider");



ALTER TABLE ONLY "public"."invitations"
    ADD CONSTRAINT "invitations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."invoices"
    ADD CONSTRAINT "invoices_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."journey_enrollments"
    ADD CONSTRAINT "journey_enrollments_journey_id_recipient_email_key" UNIQUE ("journey_id", "recipient_email");



ALTER TABLE ONLY "public"."journey_enrollments"
    ADD CONSTRAINT "journey_enrollments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."journey_steps"
    ADD CONSTRAINT "journey_steps_journey_id_step_order_key" UNIQUE ("journey_id", "step_order");



ALTER TABLE ONLY "public"."journey_steps"
    ADD CONSTRAINT "journey_steps_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."knowledge_chunks"
    ADD CONSTRAINT "knowledge_chunks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."knowledge_sources"
    ADD CONSTRAINT "knowledge_sources_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."payment_sessions"
    ADD CONSTRAINT "payment_sessions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."payment_sessions"
    ADD CONSTRAINT "payment_sessions_tran_id_key" UNIQUE ("tran_id");



ALTER TABLE ONLY "public"."plans"
    ADD CONSTRAINT "plans_code_key" UNIQUE ("code");



ALTER TABLE ONLY "public"."plans"
    ADD CONSTRAINT "plans_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_admins"
    ADD CONSTRAINT "platform_admins_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_admins"
    ADD CONSTRAINT "platform_admins_user_id_role_key" UNIQUE ("user_id", "role");



ALTER TABLE ONLY "public"."platform_announcements"
    ADD CONSTRAINT "platform_announcements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_settings"
    ADD CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("key");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."saved_replies"
    ADD CONSTRAINT "saved_replies_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."subscriptions"
    ADD CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."subscriptions"
    ADD CONSTRAINT "subscriptions_workspace_id_key" UNIQUE ("workspace_id");



ALTER TABLE ONLY "public"."tasks"
    ADD CONSTRAINT "tasks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."usage_counters"
    ADD CONSTRAINT "usage_counters_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."usage_counters"
    ADD CONSTRAINT "usage_counters_workspace_id_metric_period_start_key" UNIQUE ("workspace_id", "metric", "period_start");



ALTER TABLE ONLY "public"."usage_events"
    ADD CONSTRAINT "usage_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."webchat_chat_agents"
    ADD CONSTRAINT "webchat_chat_agents_integration_key_key" UNIQUE ("integration_id", "agent_key");



ALTER TABLE ONLY "public"."webchat_chat_agents"
    ADD CONSTRAINT "webchat_chat_agents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."webhook_deliveries"
    ADD CONSTRAINT "webhook_deliveries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."workspace_email_senders"
    ADD CONSTRAINT "workspace_email_senders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."workspace_email_senders"
    ADD CONSTRAINT "workspace_email_senders_workspace_id_from_email_key" UNIQUE ("workspace_id", "from_email");



ALTER TABLE ONLY "public"."workspace_feature_flags"
    ADD CONSTRAINT "workspace_feature_flags_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."workspace_feature_flags"
    ADD CONSTRAINT "workspace_feature_flags_workspace_id_flag_key_key" UNIQUE ("workspace_id", "flag_key");



ALTER TABLE ONLY "public"."workspace_members"
    ADD CONSTRAINT "workspace_members_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."workspace_members"
    ADD CONSTRAINT "workspace_members_workspace_id_user_id_key" UNIQUE ("workspace_id", "user_id");



ALTER TABLE ONLY "public"."workspaces"
    ADD CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."workspaces"
    ADD CONSTRAINT "workspaces_slug_key" UNIQUE ("slug");



CREATE INDEX "agent_deployments_agent_idx" ON "public"."agent_deployments" USING "btree" ("agent_id");



CREATE INDEX "agent_deployments_workspace_idx" ON "public"."agent_deployments" USING "btree" ("workspace_id");



CREATE INDEX "assignment_rules_ws_priority_idx" ON "public"."assignment_rules" USING "btree" ("workspace_id", "is_enabled", "priority");



CREATE INDEX "automation_queue_due_idx" ON "public"."automation_queue" USING "btree" ("status", "resume_at") WHERE ("status" = 'pending'::"text");



CREATE INDEX "automation_runs_automation_started_idx" ON "public"."automation_runs" USING "btree" ("automation_id", "started_at" DESC);



CREATE INDEX "automation_runs_dedup_idx" ON "public"."automation_runs" USING "btree" ("automation_id", "dedup_key") WHERE ("dedup_key" IS NOT NULL);



CREATE INDEX "automation_runs_workspace_started_idx" ON "public"."automation_runs" USING "btree" ("workspace_id", "started_at" DESC);



CREATE INDEX "automation_webhooks_automation_idx" ON "public"."automation_webhooks" USING "btree" ("automation_id");



CREATE INDEX "contact_segments_workspace_idx" ON "public"."contact_segments" USING "btree" ("workspace_id");



CREATE INDEX "conversations_external_thread_idx" ON "public"."conversations" USING "btree" ("workspace_id", "channel", "external_thread_id");



CREATE INDEX "conversations_selected_agent_idx" ON "public"."conversations" USING "btree" ("selected_agent_id") WHERE ("selected_agent_id" IS NOT NULL);



CREATE INDEX "email_journeys_workspace_id_status_idx" ON "public"."email_journeys" USING "btree" ("workspace_id", "status");



CREATE INDEX "idx_campaigns_scheduled" ON "public"."campaigns" USING "btree" ("scheduled_for") WHERE ("status" = 'scheduled'::"text");



CREATE INDEX "idx_campaigns_workspace_created" ON "public"."campaigns" USING "btree" ("workspace_id", "created_at" DESC);



CREATE UNIQUE INDEX "idx_invoices_number" ON "public"."invoices" USING "btree" ("number");



CREATE INDEX "idx_invoices_workspace" ON "public"."invoices" USING "btree" ("workspace_id", "created_at" DESC);



CREATE INDEX "idx_payment_sessions_tran" ON "public"."payment_sessions" USING "btree" ("tran_id");



CREATE INDEX "idx_payment_sessions_workspace" ON "public"."payment_sessions" USING "btree" ("workspace_id", "created_at" DESC);



CREATE INDEX "idx_recipients_campaign" ON "public"."campaign_recipients" USING "btree" ("campaign_id", "created_at" DESC);



CREATE UNIQUE INDEX "idx_recipients_campaign_contact" ON "public"."campaign_recipients" USING "btree" ("campaign_id", "contact_id") WHERE ("contact_id" IS NOT NULL);



CREATE INDEX "idx_recipients_contact" ON "public"."campaign_recipients" USING "btree" ("contact_id");



CREATE INDEX "idx_suppressions_workspace_email" ON "public"."email_suppressions" USING "btree" ("workspace_id", "email");



CREATE INDEX "idx_templates_workspace" ON "public"."campaign_templates" USING "btree" ("workspace_id", "created_at" DESC);



CREATE INDEX "idx_usage_counters_ws" ON "public"."usage_counters" USING "btree" ("workspace_id", "period_start" DESC);



CREATE INDEX "idx_usage_events_ws" ON "public"."usage_events" USING "btree" ("workspace_id", "created_at" DESC);



CREATE INDEX "idx_ws_senders_workspace" ON "public"."workspace_email_senders" USING "btree" ("workspace_id");



CREATE INDEX "integrations_lookup_idx" ON "public"."integrations" USING "btree" ("provider", "external_account_id");



CREATE INDEX "journey_enrollments_status_next_run_at_idx" ON "public"."journey_enrollments" USING "btree" ("status", "next_run_at");



CREATE INDEX "journey_enrollments_workspace_id_journey_id_idx" ON "public"."journey_enrollments" USING "btree" ("workspace_id", "journey_id");



CREATE INDEX "journey_steps_journey_id_step_order_idx" ON "public"."journey_steps" USING "btree" ("journey_id", "step_order");



CREATE INDEX "knowledge_chunks_embedding_idx" ON "public"."knowledge_chunks" USING "hnsw" ("embedding" "public"."vector_cosine_ops");



CREATE INDEX "knowledge_chunks_source_idx" ON "public"."knowledge_chunks" USING "btree" ("source_id");



CREATE INDEX "messages_external_id_idx" ON "public"."messages" USING "btree" ("external_message_id") WHERE ("external_message_id" IS NOT NULL);



CREATE INDEX "webchat_chat_agents_enabled_idx" ON "public"."webchat_chat_agents" USING "btree" ("integration_id", "is_enabled");



CREATE INDEX "webchat_chat_agents_workspace_idx" ON "public"."webchat_chat_agents" USING "btree" ("workspace_id");



CREATE INDEX "webhook_deliveries_automation_idx" ON "public"."webhook_deliveries" USING "btree" ("automation_id", "created_at" DESC);



CREATE INDEX "webhook_deliveries_ws_created_idx" ON "public"."webhook_deliveries" USING "btree" ("workspace_id", "created_at" DESC);



CREATE OR REPLACE TRIGGER "assignment_rules_set_updated_at" BEFORE UPDATE ON "public"."assignment_rules" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_announcements_updated" BEFORE UPDATE ON "public"."platform_announcements" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_coupons_updated" BEFORE UPDATE ON "public"."coupons" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_flags_updated" BEFORE UPDATE ON "public"."workspace_feature_flags" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_integrations_updated_at" BEFORE UPDATE ON "public"."integrations" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "sync_webchat_conversation_lifecycle_trigger" BEFORE INSERT OR UPDATE ON "public"."conversations" FOR EACH ROW EXECUTE FUNCTION "public"."sync_webchat_conversation_lifecycle"();



CREATE OR REPLACE TRIGGER "t_automation_webhooks_updated" BEFORE UPDATE ON "public"."automation_webhooks" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_automations_updated" BEFORE UPDATE ON "public"."automations" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_companies_updated" BEFORE UPDATE ON "public"."companies" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_contacts_updated" BEFORE UPDATE ON "public"."contacts" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_plans_updated" BEFORE UPDATE ON "public"."plans" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_profiles_updated" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_subscriptions_updated" BEFORE UPDATE ON "public"."subscriptions" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_tasks_updated" BEFORE UPDATE ON "public"."tasks" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_usage_counters_updated" BEFORE UPDATE ON "public"."usage_counters" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_workspaces_updated" BEFORE UPDATE ON "public"."workspaces" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_agent_deployments_set_updated_at" BEFORE UPDATE ON "public"."agent_deployments" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_ai_agents_updated_at" BEFORE UPDATE ON "public"."ai_agents" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_campaigns_updated_at" BEFORE UPDATE ON "public"."campaigns" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_contact_segments_upd" BEFORE UPDATE ON "public"."contact_segments" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_email_journeys_upd" BEFORE UPDATE ON "public"."email_journeys" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_email_settings_updated_at" BEFORE UPDATE ON "public"."email_settings" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_invoices_updated_at" BEFORE UPDATE ON "public"."invoices" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_journey_steps_upd" BEFORE UPDATE ON "public"."journey_steps" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_payment_sessions_updated_at" BEFORE UPDATE ON "public"."payment_sessions" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_suppressions_updated" BEFORE UPDATE ON "public"."email_suppressions" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_templates_updated_at" BEFORE UPDATE ON "public"."campaign_templates" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_ws_senders_updated" BEFORE UPDATE ON "public"."workspace_email_senders" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "validate_conversation_selected_agent_scope_trigger" BEFORE INSERT OR UPDATE OF "selected_agent_id", "workspace_id" ON "public"."conversations" FOR EACH ROW EXECUTE FUNCTION "public"."validate_conversation_selected_agent_scope"();



CREATE OR REPLACE TRIGGER "validate_webchat_chat_agent_scope_trigger" BEFORE INSERT OR UPDATE ON "public"."webchat_chat_agents" FOR EACH ROW EXECUTE FUNCTION "public"."validate_webchat_chat_agent_scope"();



ALTER TABLE ONLY "public"."activities"
    ADD CONSTRAINT "activities_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."activities"
    ADD CONSTRAINT "activities_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."agent_deployments"
    ADD CONSTRAINT "agent_deployments_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."agent_deployments"
    ADD CONSTRAINT "agent_deployments_integration_id_fkey" FOREIGN KEY ("integration_id") REFERENCES "public"."integrations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."agent_deployments"
    ADD CONSTRAINT "agent_deployments_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."agent_knowledge_sources"
    ADD CONSTRAINT "agent_knowledge_sources_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."agent_knowledge_sources"
    ADD CONSTRAINT "agent_knowledge_sources_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "public"."knowledge_sources"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_agents"
    ADD CONSTRAINT "ai_agents_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."api_keys"
    ADD CONSTRAINT "api_keys_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."api_keys"
    ADD CONSTRAINT "api_keys_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."assignment_rules"
    ADD CONSTRAINT "assignment_rules_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."assignment_rules"
    ADD CONSTRAINT "assignment_rules_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."assignment_rules"
    ADD CONSTRAINT "assignment_rules_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_queue"
    ADD CONSTRAINT "automation_queue_automation_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "public"."automations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_queue"
    ADD CONSTRAINT "automation_queue_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "public"."automation_runs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."automation_queue"
    ADD CONSTRAINT "automation_queue_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_runs"
    ADD CONSTRAINT "automation_runs_automation_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "public"."automations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_runs"
    ADD CONSTRAINT "automation_runs_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_versions"
    ADD CONSTRAINT "automation_versions_automation_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "public"."automations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_versions"
    ADD CONSTRAINT "automation_versions_published_by_fkey" FOREIGN KEY ("published_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."automation_versions"
    ADD CONSTRAINT "automation_versions_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_webhooks"
    ADD CONSTRAINT "automation_webhooks_automation_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "public"."automations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_webhooks"
    ADD CONSTRAINT "automation_webhooks_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."automation_webhooks"
    ADD CONSTRAINT "automation_webhooks_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automations"
    ADD CONSTRAINT "automations_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."automations"
    ADD CONSTRAINT "automations_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."campaign_recipients"
    ADD CONSTRAINT "campaign_recipients_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."campaign_recipients"
    ADD CONSTRAINT "campaign_recipients_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."campaign_recipients"
    ADD CONSTRAINT "campaign_recipients_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."campaign_templates"
    ADD CONSTRAINT "campaign_templates_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."campaign_templates"
    ADD CONSTRAINT "campaign_templates_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."companies"
    ADD CONSTRAINT "companies_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."contact_segments"
    ADD CONSTRAINT "contact_segments_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."contact_segments"
    ADD CONSTRAINT "contact_segments_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."contacts"
    ADD CONSTRAINT "contacts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."contacts"
    ADD CONSTRAINT "contacts_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."contacts"
    ADD CONSTRAINT "contacts_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."conversations"
    ADD CONSTRAINT "conversations_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."conversations"
    ADD CONSTRAINT "conversations_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."conversations"
    ADD CONSTRAINT "conversations_integration_id_fkey" FOREIGN KEY ("integration_id") REFERENCES "public"."integrations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."conversations"
    ADD CONSTRAINT "conversations_selected_agent_id_fkey" FOREIGN KEY ("selected_agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."conversations"
    ADD CONSTRAINT "conversations_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."coupons"
    ADD CONSTRAINT "coupons_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."email_journeys"
    ADD CONSTRAINT "email_journeys_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."email_journeys"
    ADD CONSTRAINT "email_journeys_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."email_settings"
    ADD CONSTRAINT "email_settings_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."email_suppressions"
    ADD CONSTRAINT "email_suppressions_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."integrations"
    ADD CONSTRAINT "integrations_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."invitations"
    ADD CONSTRAINT "invitations_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."invitations"
    ADD CONSTRAINT "invitations_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."invoices"
    ADD CONSTRAINT "invoices_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."payment_sessions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."invoices"
    ADD CONSTRAINT "invoices_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."journey_enrollments"
    ADD CONSTRAINT "journey_enrollments_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."journey_enrollments"
    ADD CONSTRAINT "journey_enrollments_journey_id_fkey" FOREIGN KEY ("journey_id") REFERENCES "public"."email_journeys"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."journey_enrollments"
    ADD CONSTRAINT "journey_enrollments_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."journey_steps"
    ADD CONSTRAINT "journey_steps_journey_id_fkey" FOREIGN KEY ("journey_id") REFERENCES "public"."email_journeys"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."knowledge_chunks"
    ADD CONSTRAINT "knowledge_chunks_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "public"."knowledge_sources"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."knowledge_chunks"
    ADD CONSTRAINT "knowledge_chunks_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."knowledge_sources"
    ADD CONSTRAINT "knowledge_sources_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."payment_sessions"
    ADD CONSTRAINT "payment_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."payment_sessions"
    ADD CONSTRAINT "payment_sessions_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."platform_admins"
    ADD CONSTRAINT "platform_admins_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."platform_admins"
    ADD CONSTRAINT "platform_admins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."platform_announcements"
    ADD CONSTRAINT "platform_announcements_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."platform_settings"
    ADD CONSTRAINT "platform_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."saved_replies"
    ADD CONSTRAINT "saved_replies_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."subscriptions"
    ADD CONSTRAINT "subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id");



ALTER TABLE ONLY "public"."subscriptions"
    ADD CONSTRAINT "subscriptions_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."tasks"
    ADD CONSTRAINT "tasks_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."tasks"
    ADD CONSTRAINT "tasks_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."tasks"
    ADD CONSTRAINT "tasks_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."usage_counters"
    ADD CONSTRAINT "usage_counters_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."usage_events"
    ADD CONSTRAINT "usage_events_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."webchat_chat_agents"
    ADD CONSTRAINT "webchat_chat_agents_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."webchat_chat_agents"
    ADD CONSTRAINT "webchat_chat_agents_integration_id_fkey" FOREIGN KEY ("integration_id") REFERENCES "public"."integrations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."webchat_chat_agents"
    ADD CONSTRAINT "webchat_chat_agents_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."webhook_deliveries"
    ADD CONSTRAINT "webhook_deliveries_automation_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "public"."automations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."webhook_deliveries"
    ADD CONSTRAINT "webhook_deliveries_webhook_id_fkey" FOREIGN KEY ("webhook_id") REFERENCES "public"."automation_webhooks"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."webhook_deliveries"
    ADD CONSTRAINT "webhook_deliveries_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspace_email_senders"
    ADD CONSTRAINT "workspace_email_senders_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."workspace_email_senders"
    ADD CONSTRAINT "workspace_email_senders_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspace_feature_flags"
    ADD CONSTRAINT "workspace_feature_flags_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."workspace_feature_flags"
    ADD CONSTRAINT "workspace_feature_flags_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspace_members"
    ADD CONSTRAINT "workspace_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspace_members"
    ADD CONSTRAINT "workspace_members_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspaces"
    ADD CONSTRAINT "workspaces_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "Members can delete email settings" ON "public"."email_settings" FOR DELETE TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "Members can insert email settings" ON "public"."email_settings" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "Members can manage their workspace deployments" ON "public"."agent_deployments" USING ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "wm"
  WHERE (("wm"."workspace_id" = "agent_deployments"."workspace_id") AND ("wm"."user_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "wm"
  WHERE (("wm"."workspace_id" = "agent_deployments"."workspace_id") AND ("wm"."user_id" = "auth"."uid"())))));



CREATE POLICY "Members can update email settings" ON "public"."email_settings" FOR UPDATE TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "Members can view email settings" ON "public"."email_settings" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "Super admins manage platform settings" ON "public"."platform_settings" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."platform_admins" "pa"
  WHERE (("pa"."user_id" = "auth"."uid"()) AND ("pa"."role" = 'super_admin'::"public"."platform_role"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."platform_admins" "pa"
  WHERE (("pa"."user_id" = "auth"."uid"()) AND ("pa"."role" = 'super_admin'::"public"."platform_role")))));



CREATE POLICY "Workspace admins can manage Web Chat chat agents" ON "public"."webchat_chat_agents" USING ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "member"
  WHERE (("member"."workspace_id" = "webchat_chat_agents"."workspace_id") AND ("member"."user_id" = "auth"."uid"()) AND ("member"."role" = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "member"
  WHERE (("member"."workspace_id" = "webchat_chat_agents"."workspace_id") AND ("member"."user_id" = "auth"."uid"()) AND ("member"."role" = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))))));



CREATE POLICY "Workspace members can view Web Chat chat agents" ON "public"."webchat_chat_agents" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "member"
  WHERE (("member"."workspace_id" = "webchat_chat_agents"."workspace_id") AND ("member"."user_id" = "auth"."uid"())))));



ALTER TABLE "public"."activities" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "activities_ws" ON "public"."activities" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "admins manage campaigns" ON "public"."campaigns" TO "authenticated" USING (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



CREATE POLICY "admins manage senders" ON "public"."workspace_email_senders" TO "authenticated" USING (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



CREATE POLICY "admins manage suppressions" ON "public"."email_suppressions" TO "authenticated" USING (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



CREATE POLICY "admins manage templates" ON "public"."campaign_templates" TO "authenticated" USING (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



ALTER TABLE "public"."agent_deployments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."agent_knowledge_sources" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "agents_ws" ON "public"."ai_agents" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."ai_agents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."api_keys" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "apikeys_admin" ON "public"."api_keys" TO "authenticated" USING (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



ALTER TABLE "public"."assignment_rules" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "assignment_rules_ws" ON "public"."assignment_rules" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."audit_logs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "audit_ws" ON "public"."audit_logs" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "authenticated read live announcements" ON "public"."platform_announcements" FOR SELECT TO "authenticated" USING ((("published" = true) AND (("ends_at" IS NULL) OR ("ends_at" > "now"()))));



ALTER TABLE "public"."automation_queue" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "automation_queue_ws" ON "public"."automation_queue" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."automation_runs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "automation_runs_ws" ON "public"."automation_runs" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."automation_versions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "automation_versions_ws" ON "public"."automation_versions" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."automation_webhooks" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "automation_webhooks_ws" ON "public"."automation_webhooks" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."automations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "automations_ws" ON "public"."automations" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."campaign_recipients" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."campaign_templates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."campaigns" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "campaigns_ws" ON "public"."campaigns" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."companies" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "companies_ws" ON "public"."companies" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."contact_segments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."contacts" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "contacts_ws" ON "public"."contacts" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."conversations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "conversations_ws" ON "public"."conversations" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."coupons" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."email_journeys" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."email_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."email_suppressions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."integrations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."invitations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "invitations_workspace_admin" ON "public"."invitations" TO "authenticated" USING (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



ALTER TABLE "public"."invoices" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."journey_enrollments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."journey_steps" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."knowledge_chunks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."knowledge_sources" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "knowledge_ws" ON "public"."knowledge_sources" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "members can view senders" ON "public"."workspace_email_senders" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "members manage agent-source links" ON "public"."agent_knowledge_sources" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."ai_agents" "a"
     JOIN "public"."workspace_members" "m" ON (("m"."workspace_id" = "a"."workspace_id")))
  WHERE (("a"."id" = "agent_knowledge_sources"."agent_id") AND ("m"."user_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."ai_agents" "a"
     JOIN "public"."workspace_members" "m" ON (("m"."workspace_id" = "a"."workspace_id")))
  WHERE (("a"."id" = "agent_knowledge_sources"."agent_id") AND ("m"."user_id" = "auth"."uid"())))));



CREATE POLICY "members read chunks" ON "public"."knowledge_chunks" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "m"
  WHERE (("m"."workspace_id" = "knowledge_chunks"."workspace_id") AND ("m"."user_id" = "auth"."uid"())))));



CREATE POLICY "members read own workspace flags" ON "public"."workspace_feature_flags" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "members view suppressions" ON "public"."email_suppressions" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "members write chunks" ON "public"."knowledge_chunks" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "m"
  WHERE (("m"."workspace_id" = "knowledge_chunks"."workspace_id") AND ("m"."user_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "m"
  WHERE (("m"."workspace_id" = "knowledge_chunks"."workspace_id") AND ("m"."user_id" = "auth"."uid"())))));



CREATE POLICY "members_admin_manage" ON "public"."workspace_members" TO "authenticated" USING (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



CREATE POLICY "members_insert_if_owner" ON "public"."workspace_members" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."workspaces"
  WHERE (("workspaces"."id" = "workspace_members"."workspace_id") AND ("workspaces"."owner_id" = "auth"."uid"())))));



CREATE POLICY "members_select_own_workspaces" ON "public"."workspace_members" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."messages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "messages_ws" ON "public"."messages" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."notifications" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "notifications_own" ON "public"."notifications" TO "authenticated" USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."orders" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "orders_ws" ON "public"."orders" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."payment_sessions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."plans" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "plans_public_read" ON "public"."plans" FOR SELECT USING (("is_public" = true));



ALTER TABLE "public"."platform_admins" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."platform_announcements" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."platform_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."products" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "products_ws" ON "public"."products" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profiles_self_insert" ON "public"."profiles" FOR INSERT TO "authenticated" WITH CHECK (("id" = "auth"."uid"()));



CREATE POLICY "profiles_self_select" ON "public"."profiles" FOR SELECT TO "authenticated" USING ((("id" = "auth"."uid"()) OR "public"."shares_workspace_with"("auth"."uid"(), "id")));



CREATE POLICY "profiles_self_update" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (("id" = "auth"."uid"())) WITH CHECK (("id" = "auth"."uid"()));



ALTER TABLE "public"."saved_replies" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "saved_replies_ws" ON "public"."saved_replies" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "self_view_platform_admin" ON "public"."platform_admins" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "subs_ws" ON "public"."subscriptions" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



ALTER TABLE "public"."subscriptions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "super admins manage announcements" ON "public"."platform_announcements" TO "authenticated" USING ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role")) WITH CHECK ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role"));



CREATE POLICY "super admins manage coupons" ON "public"."coupons" TO "authenticated" USING ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role")) WITH CHECK ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role"));



CREATE POLICY "super admins manage flags" ON "public"."workspace_feature_flags" TO "authenticated" USING ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role")) WITH CHECK ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role"));



CREATE POLICY "super_admin_manage_platform_admins" ON "public"."platform_admins" TO "authenticated" USING ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role")) WITH CHECK ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role"));



ALTER TABLE "public"."tasks" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "tasks_ws" ON "public"."tasks" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."usage_counters" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "usage_counters_member_read" ON "public"."usage_counters" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."usage_events" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "usage_events_member_read" ON "public"."usage_events" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."webchat_chat_agents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."webhook_deliveries" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "webhook_deliveries_ws" ON "public"."webhook_deliveries" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "wm manage journey steps" ON "public"."journey_steps" USING ((EXISTS ( SELECT 1
   FROM "public"."email_journeys" "j"
  WHERE (("j"."id" = "journey_steps"."journey_id") AND "public"."is_workspace_member"("j"."workspace_id", "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."email_journeys" "j"
  WHERE (("j"."id" = "journey_steps"."journey_id") AND "public"."is_workspace_member"("j"."workspace_id", "auth"."uid"())))));



CREATE POLICY "wm manage journeys" ON "public"."email_journeys" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "wm manage segments" ON "public"."contact_segments" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "wm update enrollments" ON "public"."journey_enrollments" FOR UPDATE USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "wm view enrollments" ON "public"."journey_enrollments" FOR SELECT USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "workspace admins write integrations" ON "public"."integrations" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "workspace members can view their invoices" ON "public"."invoices" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "workspace members can view their payment sessions" ON "public"."payment_sessions" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "workspace members read integrations" ON "public"."integrations" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "workspace members view campaigns" ON "public"."campaigns" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "workspace members view recipients" ON "public"."campaign_recipients" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "workspace members view templates" ON "public"."campaign_templates" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."workspace_email_senders" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."workspace_feature_flags" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."workspace_members" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."workspaces" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "workspaces_create_own" ON "public"."workspaces" FOR INSERT TO "authenticated" WITH CHECK (("owner_id" = "auth"."uid"()));



CREATE POLICY "workspaces_member_select" ON "public"."workspaces" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("id", "auth"."uid"()));



CREATE POLICY "workspaces_owner_delete" ON "public"."workspaces" FOR DELETE TO "authenticated" USING (("owner_id" = "auth"."uid"()));



CREATE POLICY "workspaces_owner_update" ON "public"."workspaces" FOR UPDATE TO "authenticated" USING (("owner_id" = "auth"."uid"())) WITH CHECK (("owner_id" = "auth"."uid"()));



REVOKE USAGE ON SCHEMA "public" FROM PUBLIC;
GRANT ALL ON SCHEMA "public" TO "anon";
GRANT ALL ON SCHEMA "public" TO "authenticated";
GRANT ALL ON SCHEMA "public" TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_ai_cost_leaderboard"("_limit" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_ai_cost_leaderboard"("_limit" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_ai_cost_leaderboard"("_limit" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_delete_announcement"("_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_delete_announcement"("_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_delete_announcement"("_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_delete_coupon"("_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_delete_coupon"("_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_delete_coupon"("_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_delete_workspace"("_workspace_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_delete_workspace"("_workspace_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_delete_workspace"("_workspace_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_delete_workspace_flag"("_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_delete_workspace_flag"("_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_delete_workspace_flag"("_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_get_platform_setting"("_key" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_get_platform_setting"("_key" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_get_platform_setting"("_key" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_growth_daily"("_days" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_growth_daily"("_days" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_growth_daily"("_days" integer) TO "service_role";



GRANT SELECT ON TABLE "public"."platform_announcements" TO "anon";
GRANT SELECT ON TABLE "public"."platform_announcements" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_announcements" TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_announcements"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_announcements"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_announcements"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_audit_logs"("_limit" integer, "_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_audit_logs"("_limit" integer, "_offset" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_audit_logs"("_limit" integer, "_offset" integer) TO "service_role";



GRANT SELECT ON TABLE "public"."coupons" TO "authenticated";
GRANT ALL ON TABLE "public"."coupons" TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_coupons"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_coupons"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_coupons"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_invoices"("_limit" integer, "_offset" integer, "_status" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_invoices"("_limit" integer, "_offset" integer, "_status" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_invoices"("_limit" integer, "_offset" integer, "_status" "text") TO "service_role";



GRANT SELECT ON TABLE "public"."plans" TO "anon";
GRANT SELECT ON TABLE "public"."plans" TO "authenticated";
GRANT ALL ON TABLE "public"."plans" TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_plans"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_plans"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_plans"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_subscriptions"("_limit" integer, "_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_subscriptions"("_limit" integer, "_offset" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_subscriptions"("_limit" integer, "_offset" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_users"("_limit" integer, "_offset" integer, "_search" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_users"("_limit" integer, "_offset" integer, "_search" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_users"("_limit" integer, "_offset" integer, "_search" "text") TO "service_role";



GRANT SELECT ON TABLE "public"."workspace_feature_flags" TO "authenticated";
GRANT ALL ON TABLE "public"."workspace_feature_flags" TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_workspace_flags"("_workspace_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_workspace_flags"("_workspace_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_workspace_flags"("_workspace_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_workspaces"("_limit" integer, "_offset" integer, "_search" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_workspaces"("_limit" integer, "_offset" integer, "_search" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_workspaces"("_limit" integer, "_offset" integer, "_search" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_platform_admins"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_platform_admins"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_platform_admins"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_platform_stats"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_platform_stats"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_platform_stats"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_refund_invoice"("_invoice_id" "uuid", "_reason" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_refund_invoice"("_invoice_id" "uuid", "_reason" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_refund_invoice"("_invoice_id" "uuid", "_reason" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_revenue_trend"("_months" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_revenue_trend"("_months" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_revenue_trend"("_months" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_set_platform_setting"("_key" "text", "_value" "jsonb", "_is_secret" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_set_platform_setting"("_key" "text", "_value" "jsonb", "_is_secret" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_set_platform_setting"("_key" "text", "_value" "jsonb", "_is_secret" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_set_workspace_flag"("_workspace_id" "uuid", "_flag_key" "text", "_enabled" boolean, "_notes" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_set_workspace_flag"("_workspace_id" "uuid", "_flag_key" "text", "_enabled" boolean, "_notes" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_set_workspace_flag"("_workspace_id" "uuid", "_flag_key" "text", "_enabled" boolean, "_notes" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_set_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text", "_status" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_set_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text", "_status" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_set_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text", "_status" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_system_health"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_system_health"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_system_health"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_update_plan"("_id" "uuid", "_name" "text", "_description" "text", "_is_public" boolean, "_price_monthly_cents" integer, "_price_yearly_cents" integer, "_trial_days" integer, "_limit_team_members" integer, "_limit_ai_tokens" integer, "_limit_monthly_messages" integer, "_limit_contacts" integer, "_limit_storage_mb" integer, "_limit_kb_mb" integer, "_limit_automations" integer, "_limit_campaigns" integer, "_limit_channels" integer, "_sort_order" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_update_plan"("_id" "uuid", "_name" "text", "_description" "text", "_is_public" boolean, "_price_monthly_cents" integer, "_price_yearly_cents" integer, "_trial_days" integer, "_limit_team_members" integer, "_limit_ai_tokens" integer, "_limit_monthly_messages" integer, "_limit_contacts" integer, "_limit_storage_mb" integer, "_limit_kb_mb" integer, "_limit_automations" integer, "_limit_campaigns" integer, "_limit_channels" integer, "_sort_order" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_update_plan"("_id" "uuid", "_name" "text", "_description" "text", "_is_public" boolean, "_price_monthly_cents" integer, "_price_yearly_cents" integer, "_trial_days" integer, "_limit_team_members" integer, "_limit_ai_tokens" integer, "_limit_monthly_messages" integer, "_limit_contacts" integer, "_limit_storage_mb" integer, "_limit_kb_mb" integer, "_limit_automations" integer, "_limit_campaigns" integer, "_limit_channels" integer, "_sort_order" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_upsert_announcement"("_id" "uuid", "_title" "text", "_body" "text", "_level" "text", "_published" boolean, "_dismissible" boolean, "_ends_at" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_upsert_announcement"("_id" "uuid", "_title" "text", "_body" "text", "_level" "text", "_published" boolean, "_dismissible" boolean, "_ends_at" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_upsert_announcement"("_id" "uuid", "_title" "text", "_body" "text", "_level" "text", "_published" boolean, "_dismissible" boolean, "_ends_at" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_upsert_coupon"("_id" "uuid", "_code" "text", "_description" "text", "_discount_percent" integer, "_discount_cents" integer, "_duration" "text", "_duration_months" integer, "_max_redemptions" integer, "_valid_until" timestamp with time zone, "_active" boolean, "_applies_to_plans" "text"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_upsert_coupon"("_id" "uuid", "_code" "text", "_description" "text", "_discount_percent" integer, "_discount_cents" integer, "_duration" "text", "_duration_months" integer, "_max_redemptions" integer, "_valid_until" timestamp with time zone, "_active" boolean, "_applies_to_plans" "text"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_upsert_coupon"("_id" "uuid", "_code" "text", "_description" "text", "_discount_percent" integer, "_discount_cents" integer, "_duration" "text", "_duration_months" integer, "_max_redemptions" integer, "_valid_until" timestamp with time zone, "_active" boolean, "_applies_to_plans" "text"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_workspace_detail"("_workspace_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_workspace_detail"("_workspace_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_workspace_detail"("_workspace_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."change_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."change_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text") TO "service_role";



GRANT SELECT ON TABLE "public"."platform_admins" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_admins" TO "service_role";



REVOKE ALL ON FUNCTION "public"."claim_super_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."claim_super_admin"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."configure_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid", "_chat_agents" "jsonb", "_business_hours" "jsonb", "_handoff_keywords" "text"[], "_handoff_message" "text", "_out_of_hours_message" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."configure_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid", "_chat_agents" "jsonb", "_business_hours" "jsonb", "_handoff_keywords" "text"[], "_handoff_message" "text", "_out_of_hours_message" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."disable_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."disable_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid") TO "authenticated";



GRANT ALL ON FUNCTION "public"."enroll_in_journey"("_workspace_id" "uuid", "_journey_id" "uuid", "_email" "text", "_contact_id" "uuid", "_metadata" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."enroll_in_journey"("_workspace_id" "uuid", "_journey_id" "uuid", "_email" "text", "_contact_id" "uuid", "_metadata" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."grant_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."grant_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."increment_usage"("_workspace_id" "uuid", "_metric" "text", "_delta" bigint, "_metadata" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."increment_usage"("_workspace_id" "uuid", "_metric" "text", "_delta" bigint, "_metadata" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."increment_usage"("_workspace_id" "uuid", "_metric" "text", "_delta" bigint, "_metadata" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."insert_webchat_ai_reply_if_enabled"("_workspace_id" "uuid", "_conversation_id" "uuid", "_body" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."insert_webchat_ai_reply_if_enabled"("_workspace_id" "uuid", "_conversation_id" "uuid", "_body" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."is_workspace_member"("_workspace_id" "uuid", "_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_workspace_member"("_workspace_id" "uuid", "_user_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."match_contacts_for_segment"("_workspace_id" "uuid", "_segment" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."match_contacts_for_segment"("_workspace_id" "uuid", "_segment" "jsonb") TO "authenticated";



GRANT ALL ON FUNCTION "public"."recount_segment"("_segment_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."recount_segment"("_segment_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."revoke_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."revoke_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_updated_at"() FROM PUBLIC;



GRANT ALL ON FUNCTION "public"."sync_segment_journeys"("_limit_journeys" integer) TO "service_role";
GRANT ALL ON FUNCTION "public"."sync_segment_journeys"("_limit_journeys" integer) TO "authenticated";



GRANT ALL ON FUNCTION "public"."workspace_plan_snapshot"("_workspace_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."workspace_plan_snapshot"("_workspace_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."workspace_role"("_workspace_id" "uuid", "_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."workspace_role"("_workspace_id" "uuid", "_user_id" "uuid") TO "authenticated";



GRANT SELECT,INSERT ON TABLE "public"."activities" TO "authenticated";
GRANT ALL ON TABLE "public"."activities" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."agent_deployments" TO "authenticated";
GRANT ALL ON TABLE "public"."agent_deployments" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."agent_knowledge_sources" TO "authenticated";
GRANT ALL ON TABLE "public"."agent_knowledge_sources" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."ai_agents" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_agents" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."api_keys" TO "authenticated";
GRANT ALL ON TABLE "public"."api_keys" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."assignment_rules" TO "authenticated";
GRANT ALL ON TABLE "public"."assignment_rules" TO "service_role";



GRANT SELECT,INSERT ON TABLE "public"."audit_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."audit_logs" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."automation_queue" TO "authenticated";
GRANT ALL ON TABLE "public"."automation_queue" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."automation_runs" TO "authenticated";
GRANT ALL ON TABLE "public"."automation_runs" TO "service_role";



GRANT SELECT,INSERT,DELETE ON TABLE "public"."automation_versions" TO "authenticated";
GRANT ALL ON TABLE "public"."automation_versions" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."automation_webhooks" TO "authenticated";
GRANT ALL ON TABLE "public"."automation_webhooks" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."automations" TO "authenticated";
GRANT ALL ON TABLE "public"."automations" TO "service_role";



GRANT SELECT ON TABLE "public"."campaign_recipients" TO "authenticated";
GRANT ALL ON TABLE "public"."campaign_recipients" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."campaign_templates" TO "authenticated";
GRANT ALL ON TABLE "public"."campaign_templates" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."campaigns" TO "authenticated";
GRANT ALL ON TABLE "public"."campaigns" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."companies" TO "authenticated";
GRANT ALL ON TABLE "public"."companies" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."contact_segments" TO "authenticated";
GRANT ALL ON TABLE "public"."contact_segments" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."contacts" TO "authenticated";
GRANT ALL ON TABLE "public"."contacts" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."conversations" TO "authenticated";
GRANT ALL ON TABLE "public"."conversations" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."email_journeys" TO "authenticated";
GRANT ALL ON TABLE "public"."email_journeys" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."email_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."email_settings" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."email_suppressions" TO "authenticated";
GRANT ALL ON TABLE "public"."email_suppressions" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."integrations" TO "authenticated";
GRANT ALL ON TABLE "public"."integrations" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."invitations" TO "authenticated";
GRANT ALL ON TABLE "public"."invitations" TO "service_role";



GRANT SELECT,USAGE ON SEQUENCE "public"."invoice_number_seq" TO "service_role";



GRANT SELECT ON TABLE "public"."invoices" TO "authenticated";
GRANT ALL ON TABLE "public"."invoices" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."journey_enrollments" TO "authenticated";
GRANT ALL ON TABLE "public"."journey_enrollments" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."journey_steps" TO "authenticated";
GRANT ALL ON TABLE "public"."journey_steps" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."knowledge_chunks" TO "authenticated";
GRANT ALL ON TABLE "public"."knowledge_chunks" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."knowledge_sources" TO "authenticated";
GRANT ALL ON TABLE "public"."knowledge_sources" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."messages" TO "authenticated";
GRANT ALL ON TABLE "public"."messages" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."notifications" TO "authenticated";
GRANT ALL ON TABLE "public"."notifications" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."orders" TO "authenticated";
GRANT ALL ON TABLE "public"."orders" TO "service_role";



GRANT SELECT ON TABLE "public"."payment_sessions" TO "authenticated";
GRANT ALL ON TABLE "public"."payment_sessions" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."platform_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_settings" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."products" TO "authenticated";
GRANT ALL ON TABLE "public"."products" TO "service_role";



GRANT SELECT,INSERT,UPDATE ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."saved_replies" TO "authenticated";
GRANT ALL ON TABLE "public"."saved_replies" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."subscriptions" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."tasks" TO "authenticated";
GRANT ALL ON TABLE "public"."tasks" TO "service_role";



GRANT SELECT ON TABLE "public"."usage_counters" TO "authenticated";
GRANT ALL ON TABLE "public"."usage_counters" TO "service_role";



GRANT SELECT ON TABLE "public"."usage_events" TO "authenticated";
GRANT ALL ON TABLE "public"."usage_events" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."webchat_chat_agents" TO "authenticated";
GRANT ALL ON TABLE "public"."webchat_chat_agents" TO "service_role";



GRANT SELECT,INSERT ON TABLE "public"."webhook_deliveries" TO "authenticated";
GRANT ALL ON TABLE "public"."webhook_deliveries" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."workspace_email_senders" TO "authenticated";
GRANT ALL ON TABLE "public"."workspace_email_senders" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."workspace_members" TO "authenticated";
GRANT ALL ON TABLE "public"."workspace_members" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."workspaces" TO "authenticated";
GRANT ALL ON TABLE "public"."workspaces" TO "service_role";







SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "postgres";


CREATE TYPE "public"."app_role" AS ENUM (
    'owner',
    'admin',
    'member',
    'viewer'
);


ALTER TYPE "public"."app_role" OWNER TO "postgres";


CREATE TYPE "public"."conversation_channel" AS ENUM (
    'email',
    'whatsapp',
    'messenger',
    'instagram',
    'sms',
    'webchat',
    'tiktok'
);


ALTER TYPE "public"."conversation_channel" OWNER TO "postgres";


CREATE TYPE "public"."conversation_status" AS ENUM (
    'open',
    'pending',
    'resolved',
    'snoozed'
);


ALTER TYPE "public"."conversation_status" OWNER TO "postgres";


CREATE TYPE "public"."deal_status" AS ENUM (
    'open',
    'won',
    'lost'
);


ALTER TYPE "public"."deal_status" OWNER TO "postgres";


CREATE TYPE "public"."invite_status" AS ENUM (
    'pending',
    'accepted',
    'revoked'
);


ALTER TYPE "public"."invite_status" OWNER TO "postgres";


CREATE TYPE "public"."message_direction" AS ENUM (
    'inbound',
    'outbound'
);


ALTER TYPE "public"."message_direction" OWNER TO "postgres";


CREATE TYPE "public"."notification_type" AS ENUM (
    'message',
    'deal',
    'task',
    'system',
    'mention'
);


ALTER TYPE "public"."notification_type" OWNER TO "postgres";


CREATE TYPE "public"."platform_role" AS ENUM (
    'super_admin',
    'support',
    'manager',
    'finance'
);


ALTER TYPE "public"."platform_role" OWNER TO "postgres";


CREATE TYPE "public"."subscription_status" AS ENUM (
    'trialing',
    'active',
    'past_due',
    'canceled',
    'incomplete',
    'paused'
);


ALTER TYPE "public"."subscription_status" OWNER TO "postgres";


CREATE TYPE "public"."task_priority" AS ENUM (
    'low',
    'medium',
    'high',
    'urgent'
);


ALTER TYPE "public"."task_priority" OWNER TO "postgres";


CREATE TYPE "public"."task_status" AS ENUM (
    'todo',
    'in_progress',
    'done'
);


ALTER TYPE "public"."task_status" OWNER TO "postgres";


CREATE TYPE "public"."workspace_plan" AS ENUM (
    'free',
    'starter',
    'pro',
    'enterprise',
    'trial',
    'professional',
    'business'
);


ALTER TYPE "public"."workspace_plan" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_ai_cost_leaderboard"("_limit" integer DEFAULT 20) RETURNS TABLE("workspace_id" "uuid", "workspace_name" "text", "tokens" bigint, "messages" bigint, "est_cost_cents" bigint)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_ai_cost_leaderboard"("_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_delete_announcement"("_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  DELETE FROM public.platform_announcements WHERE id = _id;
END $$;


ALTER FUNCTION "public"."admin_delete_announcement"("_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_delete_coupon"("_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  DELETE FROM public.coupons WHERE id = _id;
END $$;


ALTER FUNCTION "public"."admin_delete_coupon"("_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_delete_workspace"("_workspace_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'only super admins can delete workspaces';
  END IF;
  DELETE FROM public.workspaces WHERE id = _workspace_id;
END $$;


ALTER FUNCTION "public"."admin_delete_workspace"("_workspace_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_delete_workspace_flag"("_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  DELETE FROM public.workspace_feature_flags WHERE id = _id;
END $$;


ALTER FUNCTION "public"."admin_delete_workspace_flag"("_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_get_platform_setting"("_key" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare v jsonb;
begin
  if not exists (select 1 from public.platform_admins where user_id = auth.uid()) then
    raise exception 'forbidden';
  end if;
  select value into v from public.platform_settings where key = _key;
  return coalesce(v, '{}'::jsonb);
end; $$;


ALTER FUNCTION "public"."admin_get_platform_setting"("_key" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_growth_daily"("_days" integer DEFAULT 30) RETURNS TABLE("day" "date", "new_workspaces" integer, "new_users" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_growth_daily"("_days" integer) OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."platform_announcements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "body" "text" NOT NULL,
    "level" "text" DEFAULT 'info'::"text" NOT NULL,
    "published" boolean DEFAULT true NOT NULL,
    "dismissible" boolean DEFAULT true NOT NULL,
    "starts_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ends_at" timestamp with time zone,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "platform_announcements_level_check" CHECK (("level" = ANY (ARRAY['info'::"text", 'warning'::"text", 'critical'::"text", 'success'::"text"])))
);


ALTER TABLE "public"."platform_announcements" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_announcements"() RETURNS SETOF "public"."platform_announcements"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT * FROM public.platform_announcements ORDER BY created_at DESC;
END $$;


ALTER FUNCTION "public"."admin_list_announcements"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_audit_logs"("_limit" integer DEFAULT 200, "_offset" integer DEFAULT 0) RETURNS TABLE("id" "uuid", "workspace_id" "uuid", "workspace_name" "text", "actor_id" "uuid", "actor_email" "text", "action" "text", "target" "text", "metadata" "jsonb", "created_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_list_audit_logs"("_limit" integer, "_offset" integer) OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."coupons" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code" "text" NOT NULL,
    "description" "text",
    "discount_percent" integer,
    "discount_cents" integer,
    "currency" "text" DEFAULT 'BDT'::"text",
    "duration" "text" DEFAULT 'once'::"text" NOT NULL,
    "duration_months" integer,
    "max_redemptions" integer,
    "redeemed_count" integer DEFAULT 0 NOT NULL,
    "valid_from" timestamp with time zone DEFAULT "now"(),
    "valid_until" timestamp with time zone,
    "active" boolean DEFAULT true NOT NULL,
    "applies_to_plans" "text"[] DEFAULT '{}'::"text"[],
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "coupons_check" CHECK ((("discount_percent" IS NOT NULL) OR ("discount_cents" IS NOT NULL))),
    CONSTRAINT "coupons_discount_cents_check" CHECK (("discount_cents" >= 0)),
    CONSTRAINT "coupons_discount_percent_check" CHECK ((("discount_percent" >= 1) AND ("discount_percent" <= 100))),
    CONSTRAINT "coupons_duration_check" CHECK (("duration" = ANY (ARRAY['once'::"text", 'forever'::"text", 'repeating'::"text"])))
);


ALTER TABLE "public"."coupons" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_coupons"() RETURNS SETOF "public"."coupons"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT * FROM public.coupons ORDER BY created_at DESC;
END $$;


ALTER FUNCTION "public"."admin_list_coupons"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_invoices"("_limit" integer DEFAULT 100, "_offset" integer DEFAULT 0, "_status" "text" DEFAULT NULL::"text") RETURNS TABLE("id" "uuid", "workspace_id" "uuid", "workspace_name" "text", "number" "text", "status" "text", "amount_cents" integer, "currency" "text", "created_at" timestamp with time zone, "paid_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_list_invoices"("_limit" integer, "_offset" integer, "_status" "text") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."plans" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "is_public" boolean DEFAULT true NOT NULL,
    "price_monthly_cents" integer DEFAULT 0 NOT NULL,
    "price_yearly_cents" integer DEFAULT 0 NOT NULL,
    "currency" "text" DEFAULT 'BDT'::"text" NOT NULL,
    "trial_days" integer DEFAULT 0 NOT NULL,
    "limit_team_members" integer DEFAULT 3 NOT NULL,
    "limit_ai_tokens" integer DEFAULT 0 NOT NULL,
    "limit_monthly_messages" integer DEFAULT 500 NOT NULL,
    "limit_contacts" integer DEFAULT 500 NOT NULL,
    "limit_storage_mb" integer DEFAULT 100 NOT NULL,
    "limit_kb_mb" integer DEFAULT 20 NOT NULL,
    "limit_automations" integer DEFAULT 1 NOT NULL,
    "limit_campaigns" integer DEFAULT 1 NOT NULL,
    "limit_channels" integer DEFAULT 1 NOT NULL,
    "features" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "stripe_price_id_monthly" "text",
    "stripe_price_id_yearly" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."plans" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_plans"() RETURNS SETOF "public"."plans"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT * FROM public.plans ORDER BY sort_order NULLS LAST, price_monthly_cents;
END $$;


ALTER FUNCTION "public"."admin_list_plans"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_subscriptions"("_limit" integer DEFAULT 100, "_offset" integer DEFAULT 0) RETURNS TABLE("workspace_id" "uuid", "workspace_name" "text", "plan_code" "text", "plan_name" "text", "status" "text", "billing_interval" "text", "current_period_end" timestamp with time zone, "trial_ends_at" timestamp with time zone, "mrr_cents" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."admin_list_subscriptions"("_limit" integer, "_offset" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_users"("_limit" integer DEFAULT 100, "_offset" integer DEFAULT 0, "_search" "text" DEFAULT NULL::"text") RETURNS TABLE("id" "uuid", "email" "text", "full_name" "text", "created_at" timestamp with time zone, "workspace_count" bigint, "is_platform_admin" boolean)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."admin_list_users"("_limit" integer, "_offset" integer, "_search" "text") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."workspace_feature_flags" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "flag_key" "text" NOT NULL,
    "enabled" boolean DEFAULT true NOT NULL,
    "notes" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."workspace_feature_flags" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_workspace_flags"("_workspace_id" "uuid") RETURNS SETOF "public"."workspace_feature_flags"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY SELECT * FROM public.workspace_feature_flags WHERE workspace_id = _workspace_id ORDER BY flag_key;
END $$;


ALTER FUNCTION "public"."admin_list_workspace_flags"("_workspace_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_workspaces"("_limit" integer DEFAULT 100, "_offset" integer DEFAULT 0, "_search" "text" DEFAULT NULL::"text") RETURNS TABLE("id" "uuid", "name" "text", "slug" "text", "plan" "text", "owner_id" "uuid", "owner_email" "text", "member_count" bigint, "created_at" timestamp with time zone, "subscription_status" "text")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."admin_list_workspaces"("_limit" integer, "_offset" integer, "_search" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_platform_admins"() RETURNS TABLE("id" "uuid", "user_id" "uuid", "email" "text", "full_name" "text", "role" "public"."platform_role", "created_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."admin_platform_admins"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_platform_stats"() RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."admin_platform_stats"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_refund_invoice"("_invoice_id" "uuid", "_reason" "text" DEFAULT NULL::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_refund_invoice"("_invoice_id" "uuid", "_reason" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_revenue_trend"("_months" integer DEFAULT 12) RETURNS TABLE("month" "date", "mrr_cents" bigint, "active_subs" integer, "new_subs" integer, "churned_subs" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_revenue_trend"("_months" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_set_platform_setting"("_key" "text", "_value" "jsonb", "_is_secret" boolean DEFAULT false) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not exists (select 1 from public.platform_admins where user_id = auth.uid() and role = 'super_admin') then
    raise exception 'forbidden';
  end if;
  insert into public.platform_settings(key, value, is_secret, updated_at, updated_by)
  values (_key, _value, _is_secret, now(), auth.uid())
  on conflict (key) do update
    set value = excluded.value, is_secret = excluded.is_secret,
        updated_at = now(), updated_by = auth.uid();
end; $$;


ALTER FUNCTION "public"."admin_set_platform_setting"("_key" "text", "_value" "jsonb", "_is_secret" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_set_workspace_flag"("_workspace_id" "uuid", "_flag_key" "text", "_enabled" boolean, "_notes" "text" DEFAULT NULL::"text") RETURNS "public"."workspace_feature_flags"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_set_workspace_flag"("_workspace_id" "uuid", "_flag_key" "text", "_enabled" boolean, "_notes" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_set_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text" DEFAULT 'monthly'::"text", "_status" "text" DEFAULT 'active'::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_set_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text", "_status" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_system_health"() RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_system_health"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_update_plan"("_id" "uuid", "_name" "text" DEFAULT NULL::"text", "_description" "text" DEFAULT NULL::"text", "_is_public" boolean DEFAULT NULL::boolean, "_price_monthly_cents" integer DEFAULT NULL::integer, "_price_yearly_cents" integer DEFAULT NULL::integer, "_trial_days" integer DEFAULT NULL::integer, "_limit_team_members" integer DEFAULT NULL::integer, "_limit_ai_tokens" integer DEFAULT NULL::integer, "_limit_monthly_messages" integer DEFAULT NULL::integer, "_limit_contacts" integer DEFAULT NULL::integer, "_limit_storage_mb" integer DEFAULT NULL::integer, "_limit_kb_mb" integer DEFAULT NULL::integer, "_limit_automations" integer DEFAULT NULL::integer, "_limit_campaigns" integer DEFAULT NULL::integer, "_limit_channels" integer DEFAULT NULL::integer, "_sort_order" integer DEFAULT NULL::integer) RETURNS "public"."plans"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_update_plan"("_id" "uuid", "_name" "text", "_description" "text", "_is_public" boolean, "_price_monthly_cents" integer, "_price_yearly_cents" integer, "_trial_days" integer, "_limit_team_members" integer, "_limit_ai_tokens" integer, "_limit_monthly_messages" integer, "_limit_contacts" integer, "_limit_storage_mb" integer, "_limit_kb_mb" integer, "_limit_automations" integer, "_limit_campaigns" integer, "_limit_channels" integer, "_sort_order" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_upsert_announcement"("_id" "uuid", "_title" "text", "_body" "text", "_level" "text", "_published" boolean, "_dismissible" boolean, "_ends_at" timestamp with time zone) RETURNS "public"."platform_announcements"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_upsert_announcement"("_id" "uuid", "_title" "text", "_body" "text", "_level" "text", "_published" boolean, "_dismissible" boolean, "_ends_at" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_upsert_coupon"("_id" "uuid", "_code" "text", "_description" "text", "_discount_percent" integer, "_discount_cents" integer, "_duration" "text", "_duration_months" integer, "_max_redemptions" integer, "_valid_until" timestamp with time zone, "_active" boolean, "_applies_to_plans" "text"[]) RETURNS "public"."coupons"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."admin_upsert_coupon"("_id" "uuid", "_code" "text", "_description" "text", "_discount_percent" integer, "_discount_cents" integer, "_duration" "text", "_duration_months" integer, "_max_redemptions" integer, "_valid_until" timestamp with time zone, "_active" boolean, "_applies_to_plans" "text"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_workspace_detail"("_workspace_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  result jsonb;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  SELECT jsonb_build_object(
    'workspace', to_jsonb(w.*),
    'owner', (
      SELECT jsonb_build_object('email', p.email, 'full_name', p.full_name)
      FROM public.profiles p
      JOIN public.workspace_members wm ON wm.user_id = p.id
      WHERE wm.workspace_id = w.id AND wm.role = 'owner'
      LIMIT 1
    ),
    'subscription', (
      SELECT to_jsonb(s.*) FROM public.subscriptions s WHERE s.workspace_id = w.id LIMIT 1
    ),
    'plan', (
      SELECT jsonb_build_object('code', pl.code, 'name', pl.name, 'price_monthly_cents', pl.price_monthly_cents)
      FROM public.plans pl
      JOIN public.subscriptions s ON s.plan_id = pl.id
      WHERE s.workspace_id = w.id
      LIMIT 1
    ),
    'members', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'user_id', wm.user_id, 'role', wm.role, 'email', p.email, 'full_name', p.full_name
      ))
      FROM public.workspace_members wm
      LEFT JOIN public.profiles p ON p.id = wm.user_id
      WHERE wm.workspace_id = w.id
    ), '[]'::jsonb),
    'counts', jsonb_build_object(
      'contacts', (SELECT COUNT(*) FROM public.contacts WHERE workspace_id = w.id),
      'conversations', (SELECT COUNT(*) FROM public.conversations WHERE workspace_id = w.id),
      'messages', (SELECT COUNT(*) FROM public.messages WHERE workspace_id = w.id),
      'deals', 0,
      'agents', (SELECT COUNT(*) FROM public.ai_agents WHERE workspace_id = w.id)
    ),
    'usage', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('metric', metric, 'value', value, 'period_start', period_start))
      FROM public.usage_counters WHERE workspace_id = w.id
    ), '[]'::jsonb)
  )
  INTO result
  FROM public.workspaces w
  WHERE w.id = _workspace_id;

  RETURN result;
END;
$$;


ALTER FUNCTION "public"."admin_workspace_detail"("_workspace_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."change_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text" DEFAULT 'monthly'::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."change_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."platform_admins" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "public"."platform_role" DEFAULT 'super_admin'::"public"."platform_role" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid"
);


ALTER TABLE "public"."platform_admins" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."claim_super_admin"() RETURNS "public"."platform_admins"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."claim_super_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."configure_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid", "_chat_agents" "jsonb", "_business_hours" "jsonb", "_handoff_keywords" "text"[], "_handoff_message" "text", "_out_of_hours_message" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  selected_keys text[];
begin
  if not exists (
    select 1
    from public.workspace_members member
    where member.workspace_id = _workspace_id
      and member.user_id = auth.uid()
      and member.role in ('owner', 'admin')
  ) then
    raise exception 'Only workspace owners and admins can configure channel deployments';
  end if;

  if not exists (
    select 1
    from public.integrations integration
    where integration.id = _integration_id
      and integration.workspace_id = _workspace_id
      and integration.provider = 'webchat'
      and integration.status = 'connected'
  ) then
    raise exception 'Connected Web Chat integration not found';
  end if;

  if not exists (
    select 1
    from public.ai_agents agent
    where agent.id = _agent_id
      and agent.workspace_id = _workspace_id
      and agent.is_active = true
  ) then
    raise exception 'Activate this AI agent before deploying it';
  end if;

  if exists (
    select 1
    from public.agent_deployments deployment
    where deployment.integration_id = _integration_id
      and deployment.is_enabled = true
      and deployment.agent_id <> _agent_id
  ) then
    raise exception 'This Web Chat is deployed to another AI agent';
  end if;

  if _chat_agents is null
     or jsonb_typeof(_chat_agents) is distinct from 'array'
     or jsonb_array_length(_chat_agents) < 1
     or jsonb_array_length(_chat_agents) > 3 then
    raise exception 'Select between one and three Chat Agents';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(_chat_agents) item
    where jsonb_typeof(item) is distinct from 'object'
       or coalesce(item->>'agent_key', '') not in ('support', 'customer', 'billing')
       or length(trim(coalesce(item->>'instructions', ''))) < 1
       or length(coalesce(item->>'instructions', '')) > 4000
  ) then
    raise exception 'Every selected Chat Agent requires valid instructions';
  end if;

  if (
    select count(*) <> count(distinct item->>'agent_key')
    from jsonb_array_elements(_chat_agents) item
  ) then
    raise exception 'Duplicate Chat Agent selection';
  end if;

  if length(trim(coalesce(_handoff_message, ''))) < 1
     or length(_handoff_message) > 500
     or length(trim(coalesce(_out_of_hours_message, ''))) < 1
     or length(_out_of_hours_message) > 500
     or cardinality(coalesce(_handoff_keywords, array[]::text[])) > 20
     or exists (
       select 1 from unnest(coalesce(_handoff_keywords, array[]::text[])) keyword
       where length(trim(keyword)) < 1 or length(keyword) > 60
     ) then
    raise exception 'Invalid Web Chat availability or handoff settings';
  end if;

  select array_agg(item->>'agent_key')
  into selected_keys
  from jsonb_array_elements(_chat_agents) item;

  insert into public.agent_deployments (
    workspace_id,
    integration_id,
    agent_id,
    is_enabled,
    business_hours,
    handoff_keywords,
    handoff_message,
    out_of_hours_message
  ) values (
    _workspace_id,
    _integration_id,
    _agent_id,
    true,
    coalesce(_business_hours, '{"always":true,"tz":"UTC"}'::jsonb),
    coalesce(_handoff_keywords, array[]::text[]),
    trim(_handoff_message),
    trim(_out_of_hours_message)
  )
  on conflict (integration_id) do update
  set workspace_id = excluded.workspace_id,
      agent_id = excluded.agent_id,
      is_enabled = true,
      business_hours = excluded.business_hours,
      handoff_keywords = excluded.handoff_keywords,
      handoff_message = excluded.handoff_message,
      out_of_hours_message = excluded.out_of_hours_message,
      updated_at = now();

  insert into public.webchat_chat_agents (
    workspace_id,
    integration_id,
    agent_id,
    agent_key,
    instructions,
    is_enabled
  )
  select
    _workspace_id,
    _integration_id,
    _agent_id,
    item->>'agent_key',
    trim(item->>'instructions'),
    true
  from jsonb_array_elements(_chat_agents) item
  on conflict (integration_id, agent_key) do update
  set workspace_id = excluded.workspace_id,
      agent_id = excluded.agent_id,
      instructions = excluded.instructions,
      is_enabled = true,
      updated_at = now();

  delete from public.webchat_chat_agents profile
  where profile.integration_id = _integration_id
    and profile.workspace_id = _workspace_id
    and not (profile.agent_key = any(selected_keys));
end;
$$;


ALTER FUNCTION "public"."configure_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid", "_chat_agents" "jsonb", "_business_hours" "jsonb", "_handoff_keywords" "text"[], "_handoff_message" "text", "_out_of_hours_message" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."disable_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not exists (
    select 1
    from public.workspace_members member
    where member.workspace_id = _workspace_id
      and member.user_id = auth.uid()
      and member.role in ('owner', 'admin')
  ) then
    raise exception 'Only workspace owners and admins can configure channel deployments';
  end if;

  if not exists (
    select 1
    from public.agent_deployments deployment
    where deployment.integration_id = _integration_id
      and deployment.workspace_id = _workspace_id
      and deployment.agent_id = _agent_id
  ) then
    raise exception 'Web Chat deployment not found for this AI agent';
  end if;

  update public.agent_deployments
  set is_enabled = false,
      updated_at = now()
  where integration_id = _integration_id
    and workspace_id = _workspace_id
    and agent_id = _agent_id;

  update public.webchat_chat_agents
  set is_enabled = false,
      updated_at = now()
  where integration_id = _integration_id
    and workspace_id = _workspace_id
    and agent_id = _agent_id;
end;
$$;


ALTER FUNCTION "public"."disable_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."enroll_in_journey"("_workspace_id" "uuid", "_journey_id" "uuid", "_email" "text", "_contact_id" "uuid" DEFAULT NULL::"uuid", "_metadata" "jsonb" DEFAULT '{}'::"jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."enroll_in_journey"("_workspace_id" "uuid", "_journey_id" "uuid", "_email" "text", "_contact_id" "uuid", "_metadata" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."grant_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role" DEFAULT 'support'::"public"."platform_role") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'only super admins can grant platform roles';
  END IF;
  INSERT INTO public.platform_admins (user_id, role, created_by)
  VALUES (_user_id, _role, auth.uid())
  ON CONFLICT (user_id, role) DO NOTHING;
END $$;


ALTER FUNCTION "public"."grant_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  ws_id uuid;
  ws_slug text;
  display_name text;
  trial_plan_id uuid;
begin
  display_name := coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1));

  insert into public.profiles (id, email, full_name, avatar_url)
  values (new.id, new.email, display_name, new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;

  ws_slug := lower(regexp_replace(split_part(new.email, '@', 1), '[^a-z0-9]+', '-', 'g'))
             || '-' || substr(replace(new.id::text, '-', ''), 1, 6);

  insert into public.workspaces (name, slug, owner_id, plan)
  values (display_name || '''s Workspace', ws_slug, new.id, 'trial')
  returning id into ws_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (ws_id, new.id, 'owner');

  select id into trial_plan_id from public.plans where code = 'trial' limit 1;
  if trial_plan_id is null then
    select id into trial_plan_id from public.plans order by sort_order asc nulls last limit 1;
  end if;

  insert into public.subscriptions (workspace_id, plan_id, plan, status, trial_ends_at, current_period_end)
  values (ws_id, trial_plan_id, 'trial', 'trialing', now() + interval '14 days', now() + interval '14 days');

  insert into public.saved_replies (workspace_id, shortcut, body) values
    (ws_id, '/greet', 'Hi there! Thanks for reaching out to us. How can I help you today?'),
    (ws_id, '/pricing', 'You can find our current pricing on the Billing page. Happy to walk you through the best plan for your team.'),
    (ws_id, '/thanks', 'Thanks so much — really appreciate you taking the time. Let me know if anything else comes up!');

  return new;
end; $$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."increment_usage"("_workspace_id" "uuid", "_metric" "text", "_delta" bigint DEFAULT 1, "_metadata" "jsonb" DEFAULT '{}'::"jsonb") RETURNS bigint
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."increment_usage"("_workspace_id" "uuid", "_metric" "text", "_delta" bigint, "_metadata" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."insert_webchat_ai_reply_if_enabled"("_workspace_id" "uuid", "_conversation_id" "uuid", "_body" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  reply_id uuid;
begin
  perform 1
  from public.conversations conversation
  where conversation.id = _conversation_id
    and conversation.workspace_id = _workspace_id
    and conversation.channel = 'webchat'
    and conversation.ai_reply_enabled = true
    and conversation.closed_at is null
  for update;

  if not found then
    return null;
  end if;

  insert into public.messages (
    workspace_id,
    conversation_id,
    direction,
    body,
    delivery_status,
    is_ai
  ) values (
    _workspace_id,
    _conversation_id,
    'outbound',
    _body,
    'sent',
    true
  )
  returning id into reply_id;

  update public.conversations
  set last_message_at = now()
  where id = _conversation_id;

  return reply_id;
end;
$$;


ALTER FUNCTION "public"."insert_webchat_ai_reply_if_enabled"("_workspace_id" "uuid", "_conversation_id" "uuid", "_body" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role" DEFAULT NULL::"public"."platform_role") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.platform_admins
    WHERE user_id = _user_id
      AND (_role IS NULL OR role = _role)
  );
$$;


ALTER FUNCTION "public"."is_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_workspace_member"("_workspace_id" "uuid", "_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = _workspace_id and user_id = _user_id
  );
$$;


ALTER FUNCTION "public"."is_workspace_member"("_workspace_id" "uuid", "_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_agent_knowledge"("_agent_id" "uuid", "_query" "text", "_limit" integer DEFAULT 5) RETURNS TABLE("id" "uuid", "source_id" "uuid", "content" "text", "similarity" double precision)
    LANGUAGE "sql" STABLE
    AS $$
  select
    kc.id,
    kc.source_id,
    kc.content,
    1 - (kc.embedding <=> (_query::vector(768))) as similarity
  from public.knowledge_chunks kc
  join public.agent_knowledge_sources aks on aks.source_id = kc.source_id
  where aks.agent_id = _agent_id
  order by kc.embedding <=> (_query::vector(768))
  limit _limit;
$$;


ALTER FUNCTION "public"."match_agent_knowledge"("_agent_id" "uuid", "_query" "text", "_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_agent_knowledge"("_agent_id" "uuid", "_query" "public"."vector", "_limit" integer DEFAULT 5) RETURNS TABLE("id" "uuid", "source_id" "uuid", "content" "text", "similarity" double precision)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  select c.id, c.source_id, c.content, 1 - (c.embedding <=> _query) as similarity
  from public.knowledge_chunks c
  where c.source_id in (select source_id from public.agent_knowledge_sources where agent_id = _agent_id)
  order by c.embedding <=> _query
  limit _limit
$$;


ALTER FUNCTION "public"."match_agent_knowledge"("_agent_id" "uuid", "_query" "public"."vector", "_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_contacts_for_segment"("_workspace_id" "uuid", "_segment" "jsonb") RETURNS TABLE("id" "uuid", "email" "text", "phone" "text", "full_name" "text")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  _tags TEXT[];
  _exclude_tags TEXT[];
  _min_score INT;
  _max_score INT;
  _has_email BOOLEAN;
  _has_phone BOOLEAN;
  _search TEXT;
  _business_unit TEXT;
  _created_after TIMESTAMPTZ;
  _created_before TIMESTAMPTZ;
BEGIN
  IF NOT public.is_workspace_member(_workspace_id, auth.uid())
     AND NOT (auth.role() = 'service_role') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  _tags := COALESCE(ARRAY(SELECT jsonb_array_elements_text(_segment->'tags')), '{}');
  _exclude_tags := COALESCE(ARRAY(SELECT jsonb_array_elements_text(_segment->'exclude_tags')), '{}');
  _min_score := COALESCE((_segment->>'min_score')::INT, 0);
  _max_score := NULLIF(_segment->>'max_score','')::INT;
  _has_email := COALESCE((_segment->>'has_email')::BOOLEAN, false);
  _has_phone := COALESCE((_segment->>'has_phone')::BOOLEAN, false);
  _search := NULLIF(TRIM(_segment->>'search'), '');
  _business_unit := NULLIF(TRIM(_segment->>'business_unit'), '');
  _created_after := NULLIF(_segment->>'created_after','')::TIMESTAMPTZ;
  _created_before := NULLIF(_segment->>'created_before','')::TIMESTAMPTZ;

  RETURN QUERY
  SELECT c.id, c.email, c.phone, c.full_name
  FROM public.contacts c
  WHERE c.workspace_id = _workspace_id
    AND (array_length(_tags,1) IS NULL OR c.tags && _tags)
    AND (array_length(_exclude_tags,1) IS NULL OR NOT (c.tags && _exclude_tags))
    AND COALESCE(c.lead_score,0) >= _min_score
    AND (_max_score IS NULL OR COALESCE(c.lead_score,0) <= _max_score)
    AND (NOT _has_email OR (c.email IS NOT NULL AND c.email <> ''))
    AND (NOT _has_phone OR (c.phone IS NOT NULL AND c.phone <> ''))
    AND (_business_unit IS NULL OR c.business_unit = _business_unit)
    AND (_created_after IS NULL OR c.created_at >= _created_after)
    AND (_created_before IS NULL OR c.created_at <= _created_before)
    AND (_search IS NULL OR
         c.full_name ILIKE '%'||_search||'%' OR
         COALESCE(c.email,'') ILIKE '%'||_search||'%' OR
         COALESCE(c.phone,'') ILIKE '%'||_search||'%');
END;
$$;


ALTER FUNCTION "public"."match_contacts_for_segment"("_workspace_id" "uuid", "_segment" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_workspace_knowledge"("_workspace_id" "uuid", "_query" "text", "_limit" integer DEFAULT 5) RETURNS TABLE("id" "uuid", "source_id" "uuid", "content" "text", "similarity" double precision)
    LANGUAGE "sql" STABLE
    AS $$
  select
    kc.id,
    kc.source_id,
    kc.content,
    1 - (kc.embedding <=> (_query::vector(768))) as similarity
  from public.knowledge_chunks kc
  where kc.workspace_id = _workspace_id
  order by kc.embedding <=> (_query::vector(768))
  limit _limit;
$$;


ALTER FUNCTION "public"."match_workspace_knowledge"("_workspace_id" "uuid", "_query" "text", "_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."match_workspace_knowledge"("_workspace_id" "uuid", "_query" "public"."vector", "_limit" integer DEFAULT 5) RETURNS TABLE("id" "uuid", "source_id" "uuid", "content" "text", "similarity" double precision)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  select c.id, c.source_id, c.content, 1 - (c.embedding <=> _query) as similarity
  from public.knowledge_chunks c
  where c.workspace_id = _workspace_id
  order by c.embedding <=> _query
  limit _limit
$$;


ALTER FUNCTION "public"."match_workspace_knowledge"("_workspace_id" "uuid", "_query" "public"."vector", "_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."recount_segment"("_segment_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE _ws uuid; _filter jsonb; _n int;
BEGIN
  SELECT workspace_id, filter INTO _ws, _filter FROM public.contact_segments WHERE id = _segment_id;
  IF _ws IS NULL THEN RETURN 0; END IF;
  IF NOT public.is_workspace_member(_ws, auth.uid()) AND NOT (auth.role() = 'service_role') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  SELECT COUNT(*) INTO _n FROM public.match_contacts_for_segment(_ws, _filter);
  UPDATE public.contact_segments SET contact_count = _n, last_synced_at = now() WHERE id = _segment_id;
  RETURN _n;
END; $$;


ALTER FUNCTION "public"."recount_segment"("_segment_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."revoke_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."revoke_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."shares_workspace_with"("_a" "uuid", "_b" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members m1
    JOIN public.workspace_members m2 ON m1.workspace_id = m2.workspace_id
    WHERE m1.user_id = _a AND m2.user_id = _b
  );
$$;


ALTER FUNCTION "public"."shares_workspace_with"("_a" "uuid", "_b" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_segment_journeys"("_limit_journeys" integer DEFAULT 20) RETURNS TABLE("journey_id" "uuid", "enrolled" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  j RECORD;
  seg RECORD;
  new_count INT;
BEGIN
  FOR j IN
    SELECT ej.id, ej.workspace_id, ej.trigger_config
    FROM public.email_journeys ej
    WHERE ej.status = 'active'
      AND ej.trigger_type = 'segment'
      AND (ej.trigger_config->>'segment_id') IS NOT NULL
    ORDER BY ej.updated_at DESC
    LIMIT _limit_journeys
  LOOP
    SELECT * INTO seg FROM public.contact_segments
      WHERE id = (j.trigger_config->>'segment_id')::uuid
        AND workspace_id = j.workspace_id;
    IF NOT FOUND THEN CONTINUE; END IF;

    WITH matched AS (
      SELECT c.id, LOWER(c.email) AS email, c.full_name
      FROM public.contacts c
      WHERE c.workspace_id = j.workspace_id
        AND c.email IS NOT NULL AND c.email <> ''
        -- reuse filter fields inline (keep parity with matcher)
        AND (COALESCE(ARRAY(SELECT jsonb_array_elements_text(seg.filter->'tags')),'{}') = '{}'
             OR c.tags && ARRAY(SELECT jsonb_array_elements_text(seg.filter->'tags')))
        AND (COALESCE(ARRAY(SELECT jsonb_array_elements_text(seg.filter->'exclude_tags')),'{}') = '{}'
             OR NOT (c.tags && ARRAY(SELECT jsonb_array_elements_text(seg.filter->'exclude_tags'))))
        AND COALESCE(c.lead_score,0) >= COALESCE((seg.filter->>'min_score')::int,0)
    ), inserted AS (
      INSERT INTO public.journey_enrollments
        (workspace_id, journey_id, contact_id, recipient_email, next_run_at, metadata)
      SELECT j.workspace_id, j.id, m.id, m.email,
             now() + make_interval(mins => COALESCE(
               (SELECT MIN(delay_minutes) FROM public.journey_steps WHERE journey_id = j.id AND step_order = 0),
               0)),
             jsonb_build_object('source','segment','segment_id', seg.id, 'name', m.full_name)
      FROM matched m
      ON CONFLICT (journey_id, recipient_email) DO NOTHING
      RETURNING 1
    )
    SELECT COUNT(*)::int INTO new_count FROM inserted;

    IF new_count > 0 THEN
      UPDATE public.email_journeys SET enrolled_count = enrolled_count + new_count WHERE id = j.id;
    END IF;

    -- refresh segment stats
    UPDATE public.contact_segments
       SET last_synced_at = now(),
           contact_count = (SELECT COUNT(*) FROM public.contacts c WHERE c.workspace_id = seg.workspace_id AND c.email IS NOT NULL)
     WHERE id = seg.id;

    journey_id := j.id;
    enrolled := new_count;
    RETURN NEXT;
  END LOOP;
  RETURN;
END; $$;


ALTER FUNCTION "public"."sync_segment_journeys"("_limit_journeys" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_webchat_conversation_lifecycle"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
begin
  if new.channel = 'webchat' and new.status = 'resolved' then
    new.ai_reply_enabled := false;
    new.closed_at := coalesce(new.closed_at, now());
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."sync_webchat_conversation_lifecycle"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_conversation_selected_agent_scope"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if new.selected_agent_id is not null and not exists (
    select 1 from public.ai_agents agent
    where agent.id = new.selected_agent_id
      and agent.workspace_id = new.workspace_id
  ) then
    raise exception 'Selected AI agent must belong to the conversation workspace';
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."validate_conversation_selected_agent_scope"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_webchat_chat_agent_scope"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not exists (
    select 1
    from public.integrations integration
    where integration.id = new.integration_id
      and integration.workspace_id = new.workspace_id
      and integration.provider = 'webchat'
  ) then
    raise exception 'Web Chat integration must belong to the workspace';
  end if;

  if not exists (
    select 1
    from public.ai_agents agent
    where agent.id = new.agent_id
      and agent.workspace_id = new.workspace_id
      and agent.is_active = true
  ) then
    raise exception 'An active AI agent from this workspace is required';
  end if;

  if not exists (
    select 1
    from public.agent_deployments deployment
    where deployment.integration_id = new.integration_id
      and deployment.workspace_id = new.workspace_id
      and deployment.agent_id = new.agent_id
  ) then
    raise exception 'The AI agent must own this Web Chat deployment';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."validate_webchat_chat_agent_scope"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."workspace_plan_snapshot"("_workspace_id" "uuid") RETURNS TABLE("plan_id" "uuid", "plan_code" "text", "plan_name" "text", "status" "public"."subscription_status", "trial_ends_at" timestamp with time zone, "current_period_end" timestamp with time zone, "cancel_at_period_end" boolean, "limits" "jsonb")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."workspace_plan_snapshot"("_workspace_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."workspace_role"("_workspace_id" "uuid", "_user_id" "uuid") RETURNS "public"."app_role"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select role from public.workspace_members
  where workspace_id = _workspace_id and user_id = _user_id limit 1;
$$;


ALTER FUNCTION "public"."workspace_role"("_workspace_id" "uuid", "_user_id" "uuid") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."activities" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "actor_id" "uuid",
    "entity_type" "text" NOT NULL,
    "entity_id" "uuid",
    "action" "text" NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."activities" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."agent_deployments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "agent_id" "uuid" NOT NULL,
    "integration_id" "uuid" NOT NULL,
    "is_enabled" boolean DEFAULT true NOT NULL,
    "business_hours" "jsonb" DEFAULT '{"tz": "UTC", "always": true}'::"jsonb" NOT NULL,
    "handoff_keywords" "text"[] DEFAULT ARRAY['human'::"text", 'agent'::"text", 'representative'::"text", 'operator'::"text"] NOT NULL,
    "handoff_message" "text" DEFAULT 'A human teammate will take it from here — hang tight!'::"text" NOT NULL,
    "out_of_hours_message" "text" DEFAULT 'Thanks for reaching out! We''re currently offline and will reply during business hours.'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."agent_deployments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."agent_knowledge_sources" (
    "agent_id" "uuid" NOT NULL,
    "source_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."agent_knowledge_sources" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."ai_agents" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "role" "text",
    "model" "text" DEFAULT 'google/gemini-2.5-flash'::"text" NOT NULL,
    "temperature" numeric(3,2) DEFAULT 0.7 NOT NULL,
    "system_prompt" "text" DEFAULT 'You are a helpful assistant.'::"text" NOT NULL,
    "memory_enabled" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "description" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "tools" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL
);


ALTER TABLE "public"."ai_agents" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."api_keys" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "prefix" "text" NOT NULL,
    "last_used_at" timestamp with time zone,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "revoked_at" timestamp with time zone
);


ALTER TABLE "public"."api_keys" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."assignment_rules" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "priority" integer DEFAULT 100 NOT NULL,
    "is_enabled" boolean DEFAULT true NOT NULL,
    "match_all" boolean DEFAULT false NOT NULL,
    "keywords" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "contact_tags" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "business_unit" "text",
    "channels" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "assignee_id" "uuid",
    "queue_tag" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."assignment_rules" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."audit_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "actor_id" "uuid",
    "action" "text" NOT NULL,
    "target" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."audit_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."automation_queue" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "automation_id" "uuid" NOT NULL,
    "run_id" "uuid",
    "resume_node_id" "text",
    "resume_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "context" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "last_error" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."automation_queue" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."automation_runs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "automation_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'success'::"text" NOT NULL,
    "trigger_source" "text",
    "duration_ms" integer DEFAULT 0 NOT NULL,
    "context" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "error" "text",
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "resume_node_id" "text",
    "next_resume_at" timestamp with time zone,
    "dedup_key" "text",
    "attempt" integer DEFAULT 1 NOT NULL
);


ALTER TABLE "public"."automation_runs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."automation_versions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "automation_id" "uuid" NOT NULL,
    "version" integer NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "graph" "jsonb" NOT NULL,
    "trigger_type" "text",
    "trigger_filter" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "published_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."automation_versions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."automation_webhooks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "automation_id" "uuid" NOT NULL,
    "slug" "text" NOT NULL,
    "secret" "text" NOT NULL,
    "label" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "last_triggered_at" timestamp with time zone,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."automation_webhooks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."automations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "graph" "jsonb" DEFAULT '{"edges": [], "nodes": []}'::"jsonb" NOT NULL,
    "runs" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "trigger_type" "text",
    "last_run_at" timestamp with time zone,
    "updated_by" "uuid",
    "trigger_filter" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "dedup_key_template" "text",
    "retry_policy" "jsonb" DEFAULT '{"backoff_ms": 2000, "max_attempts": 3}'::"jsonb" NOT NULL,
    "max_runs_per_hour" integer DEFAULT 0 NOT NULL,
    "published_graph" "jsonb",
    "published_at" timestamp with time zone,
    "published_version" integer DEFAULT 0 NOT NULL
);


ALTER TABLE "public"."automations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."campaign_recipients" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "campaign_id" "uuid" NOT NULL,
    "contact_id" "uuid",
    "recipient_email" "text",
    "recipient_phone" "text",
    "status" "text" DEFAULT 'queued'::"text" NOT NULL,
    "error" "text",
    "provider_message_id" "text",
    "sent_at" timestamp with time zone,
    "delivered_at" timestamp with time zone,
    "opened_at" timestamp with time zone,
    "clicked_at" timestamp with time zone,
    "bounced_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "last_attempt_at" timestamp with time zone,
    "dlq_at" timestamp with time zone
);


ALTER TABLE "public"."campaign_recipients" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."campaign_templates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "category" "text" DEFAULT 'general'::"text" NOT NULL,
    "channel" "text" DEFAULT 'email'::"text" NOT NULL,
    "subject" "text",
    "preview_text" "text",
    "body_html" "text",
    "body_text" "text",
    "thumbnail_gradient" "text" DEFAULT 'from-primary/20 to-primary/5'::"text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."campaign_templates" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."campaigns" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "channel" "text" DEFAULT 'email'::"text" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "audience_size" integer DEFAULT 0 NOT NULL,
    "sent_count" integer DEFAULT 0 NOT NULL,
    "open_rate" numeric(5,2) DEFAULT 0 NOT NULL,
    "click_rate" numeric(5,2) DEFAULT 0 NOT NULL,
    "scheduled_for" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "subject" "text",
    "preview_text" "text",
    "body_html" "text",
    "body_text" "text",
    "from_name" "text",
    "from_email" "text",
    "reply_to" "text",
    "segment" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "template_id" "uuid",
    "sent_at" timestamp with time zone,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "delivered_count" integer DEFAULT 0 NOT NULL,
    "opened_count" integer DEFAULT 0 NOT NULL,
    "clicked_count" integer DEFAULT 0 NOT NULL,
    "failed_count" integer DEFAULT 0 NOT NULL,
    "provider_used" "text"
);


ALTER TABLE "public"."campaigns" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."companies" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "domain" "text",
    "industry" "text",
    "size" "text",
    "website" "text",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."companies" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."contact_segments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "filter" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "contact_count" integer DEFAULT 0 NOT NULL,
    "last_synced_at" timestamp with time zone,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."contact_segments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."contacts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "company_id" "uuid",
    "full_name" "text" NOT NULL,
    "email" "text",
    "phone" "text",
    "avatar_url" "text",
    "tags" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "lead_score" integer DEFAULT 0 NOT NULL,
    "notes" "text",
    "custom_fields" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "owner_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "business_unit" "text"
);


ALTER TABLE "public"."contacts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."conversations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "contact_id" "uuid",
    "channel" "public"."conversation_channel" DEFAULT 'webchat'::"public"."conversation_channel" NOT NULL,
    "subject" "text",
    "status" "public"."conversation_status" DEFAULT 'open'::"public"."conversation_status" NOT NULL,
    "assignee_id" "uuid",
    "tags" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "last_message_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "unread_count" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "integration_id" "uuid",
    "external_thread_id" "text",
    "selected_agent_id" "uuid",
    "selected_agent_name" "text",
    "selected_chat_agent_key" "text",
    "selected_chat_agent_name" "text",
    "ai_reply_enabled" boolean DEFAULT true NOT NULL,
    "closed_at" timestamp with time zone,
    CONSTRAINT "conversations_selected_chat_agent_key_check" CHECK ((("selected_chat_agent_key" IS NULL) OR ("selected_chat_agent_key" = ANY (ARRAY['support'::"text", 'customer'::"text", 'billing'::"text"]))))
);

ALTER TABLE ONLY "public"."conversations" REPLICA IDENTITY FULL;


ALTER TABLE "public"."conversations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."email_journeys" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "trigger_type" "text" DEFAULT 'manual'::"text" NOT NULL,
    "trigger_config" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "from_name" "text",
    "from_email" "text",
    "reply_to" "text",
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "enrolled_count" integer DEFAULT 0 NOT NULL,
    "completed_count" integer DEFAULT 0 NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."email_journeys" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."email_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "provider" "text" DEFAULT 'lovable'::"text" NOT NULL,
    "from_name" "text",
    "from_email" "text",
    "domain" "text",
    "reply_to" "text",
    "verified" boolean DEFAULT false NOT NULL,
    "spf_ok" boolean DEFAULT false NOT NULL,
    "dkim_ok" boolean DEFAULT false NOT NULL,
    "mx_ok" boolean DEFAULT false NOT NULL,
    "last_check_error" "text",
    "last_checked_at" timestamp with time zone,
    "verified_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "dmarc_ok" boolean DEFAULT false NOT NULL,
    "dkim_selector" "text"
);


ALTER TABLE "public"."email_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."email_suppressions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "reason" "text" DEFAULT 'unsubscribed'::"text" NOT NULL,
    "source" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."email_suppressions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."integrations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "provider" "text" NOT NULL,
    "status" "text" DEFAULT 'disconnected'::"text" NOT NULL,
    "credentials" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "webhook_verify_token" "text" DEFAULT "encode"("extensions"."gen_random_bytes"(24), 'hex'::"text") NOT NULL,
    "external_account_id" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "last_error" "text",
    "connected_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "integrations_provider_check" CHECK (("provider" = ANY (ARRAY['whatsapp'::"text", 'messenger'::"text", 'instagram'::"text", 'tiktok'::"text", 'email'::"text", 'sms'::"text", 'webchat'::"text", 'meta'::"text"]))),
    CONSTRAINT "integrations_status_check" CHECK (("status" = ANY (ARRAY['disconnected'::"text", 'connected'::"text", 'error'::"text"])))
);


ALTER TABLE "public"."integrations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."invitations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "role" "public"."app_role" DEFAULT 'member'::"public"."app_role" NOT NULL,
    "status" "public"."invite_status" DEFAULT 'pending'::"public"."invite_status" NOT NULL,
    "invited_by" "uuid",
    "token" "text" DEFAULT "encode"("extensions"."gen_random_bytes"(24), 'hex'::"text") NOT NULL,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '14 days'::interval) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."invitations" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "public"."invoice_number_seq"
    START WITH 1000
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."invoice_number_seq" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."invoices" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "session_id" "uuid",
    "number" "text" NOT NULL,
    "gateway" "text" DEFAULT 'sslcommerz'::"text" NOT NULL,
    "gateway_tran_id" "text",
    "gateway_bank_tran_id" "text",
    "amount_cents" integer NOT NULL,
    "currency" "text" DEFAULT 'BDT'::"text" NOT NULL,
    "status" "text" DEFAULT 'paid'::"text" NOT NULL,
    "plan_code" "text",
    "billing_interval" "text",
    "card_type" "text",
    "card_issuer" "text",
    "hosted_invoice_url" "text",
    "paid_at" timestamp with time zone,
    "raw_payload" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "refunded_at" timestamp with time zone,
    "refund_reason" "text"
);


ALTER TABLE "public"."invoices" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."journey_enrollments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "journey_id" "uuid" NOT NULL,
    "contact_id" "uuid",
    "recipient_email" "text" NOT NULL,
    "current_step" integer DEFAULT 0 NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "next_run_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_step_sent_at" timestamp with time zone,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "enrolled_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "completed_at" timestamp with time zone
);


ALTER TABLE "public"."journey_enrollments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."journey_steps" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "journey_id" "uuid" NOT NULL,
    "step_order" integer NOT NULL,
    "step_type" "text" DEFAULT 'email'::"text" NOT NULL,
    "delay_minutes" integer DEFAULT 0 NOT NULL,
    "subject" "text",
    "body_html" "text",
    "body_text" "text",
    "condition" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."journey_steps" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."knowledge_chunks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "source_id" "uuid" NOT NULL,
    "ord" integer DEFAULT 0 NOT NULL,
    "content" "text" NOT NULL,
    "embedding" "public"."vector"(768) NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."knowledge_chunks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."knowledge_sources" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "kind" "text" DEFAULT 'document'::"text" NOT NULL,
    "url" "text",
    "content" "text",
    "status" "text" DEFAULT 'ready'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "chunk_count" integer DEFAULT 0 NOT NULL,
    "size_bytes" integer DEFAULT 0 NOT NULL,
    "error" "text"
);


ALTER TABLE "public"."knowledge_sources" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "conversation_id" "uuid" NOT NULL,
    "direction" "public"."message_direction" NOT NULL,
    "sender_id" "uuid",
    "body" "text" NOT NULL,
    "is_ai" boolean DEFAULT false NOT NULL,
    "attachments" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "external_message_id" "text",
    "delivery_status" "text" DEFAULT 'sent'::"text" NOT NULL
);

ALTER TABLE ONLY "public"."messages" REPLICA IDENTITY FULL;


ALTER TABLE "public"."messages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "type" "public"."notification_type" DEFAULT 'system'::"public"."notification_type" NOT NULL,
    "title" "text" NOT NULL,
    "body" "text",
    "link" "text",
    "read_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."notifications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."orders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "contact_id" "uuid",
    "order_number" "text" NOT NULL,
    "total" numeric(12,2) DEFAULT 0 NOT NULL,
    "currency" "text" DEFAULT 'USD'::"text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "items" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."orders" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."payment_sessions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "user_id" "uuid",
    "gateway" "text" DEFAULT 'sslcommerz'::"text" NOT NULL,
    "tran_id" "text" NOT NULL,
    "plan_code" "text" NOT NULL,
    "billing_interval" "text" DEFAULT 'monthly'::"text" NOT NULL,
    "amount_cents" integer NOT NULL,
    "currency" "text" DEFAULT 'BDT'::"text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "gateway_session_key" "text",
    "gateway_url" "text",
    "raw_response" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."payment_sessions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."platform_settings" (
    "key" "text" NOT NULL,
    "value" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "is_secret" boolean DEFAULT false NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid"
);


ALTER TABLE "public"."platform_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."products" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "sku" "text",
    "price" numeric(12,2) DEFAULT 0 NOT NULL,
    "currency" "text" DEFAULT 'USD'::"text" NOT NULL,
    "stock" integer DEFAULT 0 NOT NULL,
    "description" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."products" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "full_name" "text",
    "avatar_url" "text",
    "phone" "text",
    "title" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."saved_replies" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "shortcut" "text" NOT NULL,
    "body" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."saved_replies" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "plan" "public"."workspace_plan" DEFAULT 'free'::"public"."workspace_plan" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "current_period_end" timestamp with time zone,
    "seats" integer DEFAULT 1 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "plan_id" "uuid" NOT NULL,
    "billing_interval" "text" DEFAULT 'monthly'::"text" NOT NULL,
    "trial_ends_at" timestamp with time zone,
    "cancel_at_period_end" boolean DEFAULT false NOT NULL,
    "provider" "text",
    "provider_customer_id" "text",
    "provider_subscription_id" "text",
    "canceled_at" timestamp with time zone
);


ALTER TABLE "public"."subscriptions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tasks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "status" "public"."task_status" DEFAULT 'todo'::"public"."task_status" NOT NULL,
    "priority" "public"."task_priority" DEFAULT 'medium'::"public"."task_priority" NOT NULL,
    "due_date" timestamp with time zone,
    "assignee_id" "uuid",
    "contact_id" "uuid",
    "deal_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."tasks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."usage_counters" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "metric" "text" NOT NULL,
    "period_start" "date" NOT NULL,
    "value" bigint DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."usage_counters" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."usage_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "metric" "text" NOT NULL,
    "delta" bigint NOT NULL,
    "actor_id" "uuid",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."usage_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."webchat_chat_agents" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "integration_id" "uuid" NOT NULL,
    "agent_id" "uuid" NOT NULL,
    "agent_key" "text" NOT NULL,
    "instructions" "text" NOT NULL,
    "is_enabled" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "webchat_chat_agents_agent_key_check" CHECK (("agent_key" = ANY (ARRAY['support'::"text", 'customer'::"text", 'billing'::"text"]))),
    CONSTRAINT "webchat_chat_agents_instructions_check" CHECK ((("length"(TRIM(BOTH FROM "instructions")) >= 1) AND ("length"(TRIM(BOTH FROM "instructions")) <= 4000)))
);


ALTER TABLE "public"."webchat_chat_agents" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."webhook_deliveries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "automation_id" "uuid",
    "webhook_id" "uuid",
    "direction" "text" NOT NULL,
    "target_url" "text",
    "status" "text" NOT NULL,
    "status_code" integer,
    "signature_valid" boolean,
    "duration_ms" integer DEFAULT 0 NOT NULL,
    "request_preview" "text",
    "response_preview" "text",
    "error" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "webhook_deliveries_direction_check" CHECK (("direction" = ANY (ARRAY['inbound'::"text", 'outbound'::"text"])))
);


ALTER TABLE "public"."webhook_deliveries" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."workspace_email_senders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "from_name" "text" NOT NULL,
    "from_email" "text" NOT NULL,
    "reply_to" "text",
    "verification_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "provider_identity_id" "text",
    "is_default" boolean DEFAULT false NOT NULL,
    "last_verified_at" timestamp with time zone,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "provider" "text"
);


ALTER TABLE "public"."workspace_email_senders" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."workspace_members" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "workspace_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "public"."app_role" DEFAULT 'member'::"public"."app_role" NOT NULL,
    "department" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."workspace_members" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."workspaces" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "logo_url" "text",
    "plan" "public"."workspace_plan" DEFAULT 'free'::"public"."workspace_plan" NOT NULL,
    "owner_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "company_legal_name" "text",
    "mailing_address_line1" "text",
    "mailing_address_line2" "text",
    "mailing_city" "text",
    "mailing_state" "text",
    "mailing_postal_code" "text",
    "mailing_country" "text"
);


ALTER TABLE "public"."workspaces" OWNER TO "postgres";


ALTER TABLE ONLY "public"."activities"
    ADD CONSTRAINT "activities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."agent_deployments"
    ADD CONSTRAINT "agent_deployments_integration_id_key" UNIQUE ("integration_id");



ALTER TABLE ONLY "public"."agent_deployments"
    ADD CONSTRAINT "agent_deployments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."agent_knowledge_sources"
    ADD CONSTRAINT "agent_knowledge_sources_pkey" PRIMARY KEY ("agent_id", "source_id");



ALTER TABLE ONLY "public"."ai_agents"
    ADD CONSTRAINT "ai_agents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."api_keys"
    ADD CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."assignment_rules"
    ADD CONSTRAINT "assignment_rules_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."automation_queue"
    ADD CONSTRAINT "automation_queue_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."automation_runs"
    ADD CONSTRAINT "automation_runs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."automation_versions"
    ADD CONSTRAINT "automation_versions_automation_id_version_key" UNIQUE ("automation_id", "version");



ALTER TABLE ONLY "public"."automation_versions"
    ADD CONSTRAINT "automation_versions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."automation_webhooks"
    ADD CONSTRAINT "automation_webhooks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."automation_webhooks"
    ADD CONSTRAINT "automation_webhooks_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."automations"
    ADD CONSTRAINT "automations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."campaign_recipients"
    ADD CONSTRAINT "campaign_recipients_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."campaign_templates"
    ADD CONSTRAINT "campaign_templates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."companies"
    ADD CONSTRAINT "companies_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contact_segments"
    ADD CONSTRAINT "contact_segments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contacts"
    ADD CONSTRAINT "contacts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."conversations"
    ADD CONSTRAINT "conversations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."coupons"
    ADD CONSTRAINT "coupons_code_key" UNIQUE ("code");



ALTER TABLE ONLY "public"."coupons"
    ADD CONSTRAINT "coupons_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."email_journeys"
    ADD CONSTRAINT "email_journeys_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."email_settings"
    ADD CONSTRAINT "email_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."email_settings"
    ADD CONSTRAINT "email_settings_workspace_id_key" UNIQUE ("workspace_id");



ALTER TABLE ONLY "public"."email_suppressions"
    ADD CONSTRAINT "email_suppressions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."email_suppressions"
    ADD CONSTRAINT "email_suppressions_workspace_id_email_key" UNIQUE ("workspace_id", "email");



ALTER TABLE ONLY "public"."integrations"
    ADD CONSTRAINT "integrations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."integrations"
    ADD CONSTRAINT "integrations_workspace_id_provider_key" UNIQUE ("workspace_id", "provider");



ALTER TABLE ONLY "public"."invitations"
    ADD CONSTRAINT "invitations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."invoices"
    ADD CONSTRAINT "invoices_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."journey_enrollments"
    ADD CONSTRAINT "journey_enrollments_journey_id_recipient_email_key" UNIQUE ("journey_id", "recipient_email");



ALTER TABLE ONLY "public"."journey_enrollments"
    ADD CONSTRAINT "journey_enrollments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."journey_steps"
    ADD CONSTRAINT "journey_steps_journey_id_step_order_key" UNIQUE ("journey_id", "step_order");



ALTER TABLE ONLY "public"."journey_steps"
    ADD CONSTRAINT "journey_steps_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."knowledge_chunks"
    ADD CONSTRAINT "knowledge_chunks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."knowledge_sources"
    ADD CONSTRAINT "knowledge_sources_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."payment_sessions"
    ADD CONSTRAINT "payment_sessions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."payment_sessions"
    ADD CONSTRAINT "payment_sessions_tran_id_key" UNIQUE ("tran_id");



ALTER TABLE ONLY "public"."plans"
    ADD CONSTRAINT "plans_code_key" UNIQUE ("code");



ALTER TABLE ONLY "public"."plans"
    ADD CONSTRAINT "plans_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_admins"
    ADD CONSTRAINT "platform_admins_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_admins"
    ADD CONSTRAINT "platform_admins_user_id_role_key" UNIQUE ("user_id", "role");



ALTER TABLE ONLY "public"."platform_announcements"
    ADD CONSTRAINT "platform_announcements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_settings"
    ADD CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("key");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."saved_replies"
    ADD CONSTRAINT "saved_replies_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."subscriptions"
    ADD CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."subscriptions"
    ADD CONSTRAINT "subscriptions_workspace_id_key" UNIQUE ("workspace_id");



ALTER TABLE ONLY "public"."tasks"
    ADD CONSTRAINT "tasks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."usage_counters"
    ADD CONSTRAINT "usage_counters_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."usage_counters"
    ADD CONSTRAINT "usage_counters_workspace_id_metric_period_start_key" UNIQUE ("workspace_id", "metric", "period_start");



ALTER TABLE ONLY "public"."usage_events"
    ADD CONSTRAINT "usage_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."webchat_chat_agents"
    ADD CONSTRAINT "webchat_chat_agents_integration_key_key" UNIQUE ("integration_id", "agent_key");



ALTER TABLE ONLY "public"."webchat_chat_agents"
    ADD CONSTRAINT "webchat_chat_agents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."webhook_deliveries"
    ADD CONSTRAINT "webhook_deliveries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."workspace_email_senders"
    ADD CONSTRAINT "workspace_email_senders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."workspace_email_senders"
    ADD CONSTRAINT "workspace_email_senders_workspace_id_from_email_key" UNIQUE ("workspace_id", "from_email");



ALTER TABLE ONLY "public"."workspace_feature_flags"
    ADD CONSTRAINT "workspace_feature_flags_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."workspace_feature_flags"
    ADD CONSTRAINT "workspace_feature_flags_workspace_id_flag_key_key" UNIQUE ("workspace_id", "flag_key");



ALTER TABLE ONLY "public"."workspace_members"
    ADD CONSTRAINT "workspace_members_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."workspace_members"
    ADD CONSTRAINT "workspace_members_workspace_id_user_id_key" UNIQUE ("workspace_id", "user_id");



ALTER TABLE ONLY "public"."workspaces"
    ADD CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."workspaces"
    ADD CONSTRAINT "workspaces_slug_key" UNIQUE ("slug");



CREATE INDEX "agent_deployments_agent_idx" ON "public"."agent_deployments" USING "btree" ("agent_id");



CREATE INDEX "agent_deployments_workspace_idx" ON "public"."agent_deployments" USING "btree" ("workspace_id");



CREATE INDEX "assignment_rules_ws_priority_idx" ON "public"."assignment_rules" USING "btree" ("workspace_id", "is_enabled", "priority");



CREATE INDEX "automation_queue_due_idx" ON "public"."automation_queue" USING "btree" ("status", "resume_at") WHERE ("status" = 'pending'::"text");



CREATE INDEX "automation_runs_automation_started_idx" ON "public"."automation_runs" USING "btree" ("automation_id", "started_at" DESC);



CREATE INDEX "automation_runs_dedup_idx" ON "public"."automation_runs" USING "btree" ("automation_id", "dedup_key") WHERE ("dedup_key" IS NOT NULL);



CREATE INDEX "automation_runs_workspace_started_idx" ON "public"."automation_runs" USING "btree" ("workspace_id", "started_at" DESC);



CREATE INDEX "automation_webhooks_automation_idx" ON "public"."automation_webhooks" USING "btree" ("automation_id");



CREATE INDEX "contact_segments_workspace_idx" ON "public"."contact_segments" USING "btree" ("workspace_id");



CREATE INDEX "conversations_external_thread_idx" ON "public"."conversations" USING "btree" ("workspace_id", "channel", "external_thread_id");



CREATE INDEX "conversations_selected_agent_idx" ON "public"."conversations" USING "btree" ("selected_agent_id") WHERE ("selected_agent_id" IS NOT NULL);



CREATE INDEX "email_journeys_workspace_id_status_idx" ON "public"."email_journeys" USING "btree" ("workspace_id", "status");



CREATE INDEX "idx_campaigns_scheduled" ON "public"."campaigns" USING "btree" ("scheduled_for") WHERE ("status" = 'scheduled'::"text");



CREATE INDEX "idx_campaigns_workspace_created" ON "public"."campaigns" USING "btree" ("workspace_id", "created_at" DESC);



CREATE UNIQUE INDEX "idx_invoices_number" ON "public"."invoices" USING "btree" ("number");



CREATE INDEX "idx_invoices_workspace" ON "public"."invoices" USING "btree" ("workspace_id", "created_at" DESC);



CREATE INDEX "idx_payment_sessions_tran" ON "public"."payment_sessions" USING "btree" ("tran_id");



CREATE INDEX "idx_payment_sessions_workspace" ON "public"."payment_sessions" USING "btree" ("workspace_id", "created_at" DESC);



CREATE INDEX "idx_recipients_campaign" ON "public"."campaign_recipients" USING "btree" ("campaign_id", "created_at" DESC);



CREATE UNIQUE INDEX "idx_recipients_campaign_contact" ON "public"."campaign_recipients" USING "btree" ("campaign_id", "contact_id") WHERE ("contact_id" IS NOT NULL);



CREATE INDEX "idx_recipients_contact" ON "public"."campaign_recipients" USING "btree" ("contact_id");



CREATE INDEX "idx_suppressions_workspace_email" ON "public"."email_suppressions" USING "btree" ("workspace_id", "email");



CREATE INDEX "idx_templates_workspace" ON "public"."campaign_templates" USING "btree" ("workspace_id", "created_at" DESC);



CREATE INDEX "idx_usage_counters_ws" ON "public"."usage_counters" USING "btree" ("workspace_id", "period_start" DESC);



CREATE INDEX "idx_usage_events_ws" ON "public"."usage_events" USING "btree" ("workspace_id", "created_at" DESC);



CREATE INDEX "idx_ws_senders_workspace" ON "public"."workspace_email_senders" USING "btree" ("workspace_id");



CREATE INDEX "integrations_lookup_idx" ON "public"."integrations" USING "btree" ("provider", "external_account_id");



CREATE INDEX "journey_enrollments_status_next_run_at_idx" ON "public"."journey_enrollments" USING "btree" ("status", "next_run_at");



CREATE INDEX "journey_enrollments_workspace_id_journey_id_idx" ON "public"."journey_enrollments" USING "btree" ("workspace_id", "journey_id");



CREATE INDEX "journey_steps_journey_id_step_order_idx" ON "public"."journey_steps" USING "btree" ("journey_id", "step_order");



CREATE INDEX "knowledge_chunks_embedding_idx" ON "public"."knowledge_chunks" USING "hnsw" ("embedding" "public"."vector_cosine_ops");



CREATE INDEX "knowledge_chunks_source_idx" ON "public"."knowledge_chunks" USING "btree" ("source_id");



CREATE INDEX "messages_external_id_idx" ON "public"."messages" USING "btree" ("external_message_id") WHERE ("external_message_id" IS NOT NULL);



CREATE INDEX "webchat_chat_agents_enabled_idx" ON "public"."webchat_chat_agents" USING "btree" ("integration_id", "is_enabled");



CREATE INDEX "webchat_chat_agents_workspace_idx" ON "public"."webchat_chat_agents" USING "btree" ("workspace_id");



CREATE INDEX "webhook_deliveries_automation_idx" ON "public"."webhook_deliveries" USING "btree" ("automation_id", "created_at" DESC);



CREATE INDEX "webhook_deliveries_ws_created_idx" ON "public"."webhook_deliveries" USING "btree" ("workspace_id", "created_at" DESC);



CREATE OR REPLACE TRIGGER "assignment_rules_set_updated_at" BEFORE UPDATE ON "public"."assignment_rules" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_announcements_updated" BEFORE UPDATE ON "public"."platform_announcements" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_coupons_updated" BEFORE UPDATE ON "public"."coupons" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_flags_updated" BEFORE UPDATE ON "public"."workspace_feature_flags" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_integrations_updated_at" BEFORE UPDATE ON "public"."integrations" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "sync_webchat_conversation_lifecycle_trigger" BEFORE INSERT OR UPDATE ON "public"."conversations" FOR EACH ROW EXECUTE FUNCTION "public"."sync_webchat_conversation_lifecycle"();



CREATE OR REPLACE TRIGGER "t_automation_webhooks_updated" BEFORE UPDATE ON "public"."automation_webhooks" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_automations_updated" BEFORE UPDATE ON "public"."automations" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_companies_updated" BEFORE UPDATE ON "public"."companies" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_contacts_updated" BEFORE UPDATE ON "public"."contacts" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_plans_updated" BEFORE UPDATE ON "public"."plans" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_profiles_updated" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_subscriptions_updated" BEFORE UPDATE ON "public"."subscriptions" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_tasks_updated" BEFORE UPDATE ON "public"."tasks" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_usage_counters_updated" BEFORE UPDATE ON "public"."usage_counters" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "t_workspaces_updated" BEFORE UPDATE ON "public"."workspaces" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_agent_deployments_set_updated_at" BEFORE UPDATE ON "public"."agent_deployments" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_ai_agents_updated_at" BEFORE UPDATE ON "public"."ai_agents" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_campaigns_updated_at" BEFORE UPDATE ON "public"."campaigns" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_contact_segments_upd" BEFORE UPDATE ON "public"."contact_segments" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_email_journeys_upd" BEFORE UPDATE ON "public"."email_journeys" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_email_settings_updated_at" BEFORE UPDATE ON "public"."email_settings" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_invoices_updated_at" BEFORE UPDATE ON "public"."invoices" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_journey_steps_upd" BEFORE UPDATE ON "public"."journey_steps" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_payment_sessions_updated_at" BEFORE UPDATE ON "public"."payment_sessions" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_suppressions_updated" BEFORE UPDATE ON "public"."email_suppressions" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_templates_updated_at" BEFORE UPDATE ON "public"."campaign_templates" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_ws_senders_updated" BEFORE UPDATE ON "public"."workspace_email_senders" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "validate_conversation_selected_agent_scope_trigger" BEFORE INSERT OR UPDATE OF "selected_agent_id", "workspace_id" ON "public"."conversations" FOR EACH ROW EXECUTE FUNCTION "public"."validate_conversation_selected_agent_scope"();



CREATE OR REPLACE TRIGGER "validate_webchat_chat_agent_scope_trigger" BEFORE INSERT OR UPDATE ON "public"."webchat_chat_agents" FOR EACH ROW EXECUTE FUNCTION "public"."validate_webchat_chat_agent_scope"();



ALTER TABLE ONLY "public"."activities"
    ADD CONSTRAINT "activities_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."activities"
    ADD CONSTRAINT "activities_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."agent_deployments"
    ADD CONSTRAINT "agent_deployments_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."agent_deployments"
    ADD CONSTRAINT "agent_deployments_integration_id_fkey" FOREIGN KEY ("integration_id") REFERENCES "public"."integrations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."agent_deployments"
    ADD CONSTRAINT "agent_deployments_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."agent_knowledge_sources"
    ADD CONSTRAINT "agent_knowledge_sources_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."agent_knowledge_sources"
    ADD CONSTRAINT "agent_knowledge_sources_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "public"."knowledge_sources"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."ai_agents"
    ADD CONSTRAINT "ai_agents_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."api_keys"
    ADD CONSTRAINT "api_keys_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."api_keys"
    ADD CONSTRAINT "api_keys_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."assignment_rules"
    ADD CONSTRAINT "assignment_rules_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."assignment_rules"
    ADD CONSTRAINT "assignment_rules_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."assignment_rules"
    ADD CONSTRAINT "assignment_rules_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_queue"
    ADD CONSTRAINT "automation_queue_automation_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "public"."automations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_queue"
    ADD CONSTRAINT "automation_queue_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "public"."automation_runs"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."automation_queue"
    ADD CONSTRAINT "automation_queue_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_runs"
    ADD CONSTRAINT "automation_runs_automation_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "public"."automations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_runs"
    ADD CONSTRAINT "automation_runs_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_versions"
    ADD CONSTRAINT "automation_versions_automation_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "public"."automations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_versions"
    ADD CONSTRAINT "automation_versions_published_by_fkey" FOREIGN KEY ("published_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."automation_versions"
    ADD CONSTRAINT "automation_versions_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_webhooks"
    ADD CONSTRAINT "automation_webhooks_automation_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "public"."automations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automation_webhooks"
    ADD CONSTRAINT "automation_webhooks_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."automation_webhooks"
    ADD CONSTRAINT "automation_webhooks_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."automations"
    ADD CONSTRAINT "automations_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."automations"
    ADD CONSTRAINT "automations_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."campaign_recipients"
    ADD CONSTRAINT "campaign_recipients_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."campaign_recipients"
    ADD CONSTRAINT "campaign_recipients_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."campaign_recipients"
    ADD CONSTRAINT "campaign_recipients_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."campaign_templates"
    ADD CONSTRAINT "campaign_templates_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."campaign_templates"
    ADD CONSTRAINT "campaign_templates_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."campaigns"
    ADD CONSTRAINT "campaigns_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."companies"
    ADD CONSTRAINT "companies_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."contact_segments"
    ADD CONSTRAINT "contact_segments_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."contact_segments"
    ADD CONSTRAINT "contact_segments_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."contacts"
    ADD CONSTRAINT "contacts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."contacts"
    ADD CONSTRAINT "contacts_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."contacts"
    ADD CONSTRAINT "contacts_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."conversations"
    ADD CONSTRAINT "conversations_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."conversations"
    ADD CONSTRAINT "conversations_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."conversations"
    ADD CONSTRAINT "conversations_integration_id_fkey" FOREIGN KEY ("integration_id") REFERENCES "public"."integrations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."conversations"
    ADD CONSTRAINT "conversations_selected_agent_id_fkey" FOREIGN KEY ("selected_agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."conversations"
    ADD CONSTRAINT "conversations_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."coupons"
    ADD CONSTRAINT "coupons_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."email_journeys"
    ADD CONSTRAINT "email_journeys_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."email_journeys"
    ADD CONSTRAINT "email_journeys_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."email_settings"
    ADD CONSTRAINT "email_settings_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."email_suppressions"
    ADD CONSTRAINT "email_suppressions_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."integrations"
    ADD CONSTRAINT "integrations_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."invitations"
    ADD CONSTRAINT "invitations_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."invitations"
    ADD CONSTRAINT "invitations_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."invoices"
    ADD CONSTRAINT "invoices_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."payment_sessions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."invoices"
    ADD CONSTRAINT "invoices_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."journey_enrollments"
    ADD CONSTRAINT "journey_enrollments_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."journey_enrollments"
    ADD CONSTRAINT "journey_enrollments_journey_id_fkey" FOREIGN KEY ("journey_id") REFERENCES "public"."email_journeys"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."journey_enrollments"
    ADD CONSTRAINT "journey_enrollments_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."journey_steps"
    ADD CONSTRAINT "journey_steps_journey_id_fkey" FOREIGN KEY ("journey_id") REFERENCES "public"."email_journeys"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."knowledge_chunks"
    ADD CONSTRAINT "knowledge_chunks_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "public"."knowledge_sources"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."knowledge_chunks"
    ADD CONSTRAINT "knowledge_chunks_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."knowledge_sources"
    ADD CONSTRAINT "knowledge_sources_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."orders"
    ADD CONSTRAINT "orders_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."payment_sessions"
    ADD CONSTRAINT "payment_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."payment_sessions"
    ADD CONSTRAINT "payment_sessions_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."platform_admins"
    ADD CONSTRAINT "platform_admins_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."platform_admins"
    ADD CONSTRAINT "platform_admins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."platform_announcements"
    ADD CONSTRAINT "platform_announcements_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."platform_settings"
    ADD CONSTRAINT "platform_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."saved_replies"
    ADD CONSTRAINT "saved_replies_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."subscriptions"
    ADD CONSTRAINT "subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id");



ALTER TABLE ONLY "public"."subscriptions"
    ADD CONSTRAINT "subscriptions_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."tasks"
    ADD CONSTRAINT "tasks_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."tasks"
    ADD CONSTRAINT "tasks_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."tasks"
    ADD CONSTRAINT "tasks_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."usage_counters"
    ADD CONSTRAINT "usage_counters_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."usage_events"
    ADD CONSTRAINT "usage_events_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."webchat_chat_agents"
    ADD CONSTRAINT "webchat_chat_agents_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "public"."ai_agents"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."webchat_chat_agents"
    ADD CONSTRAINT "webchat_chat_agents_integration_id_fkey" FOREIGN KEY ("integration_id") REFERENCES "public"."integrations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."webchat_chat_agents"
    ADD CONSTRAINT "webchat_chat_agents_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."webhook_deliveries"
    ADD CONSTRAINT "webhook_deliveries_automation_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "public"."automations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."webhook_deliveries"
    ADD CONSTRAINT "webhook_deliveries_webhook_id_fkey" FOREIGN KEY ("webhook_id") REFERENCES "public"."automation_webhooks"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."webhook_deliveries"
    ADD CONSTRAINT "webhook_deliveries_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspace_email_senders"
    ADD CONSTRAINT "workspace_email_senders_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."workspace_email_senders"
    ADD CONSTRAINT "workspace_email_senders_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspace_feature_flags"
    ADD CONSTRAINT "workspace_feature_flags_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."workspace_feature_flags"
    ADD CONSTRAINT "workspace_feature_flags_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspace_members"
    ADD CONSTRAINT "workspace_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspace_members"
    ADD CONSTRAINT "workspace_members_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspaces"
    ADD CONSTRAINT "workspaces_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "Members can delete email settings" ON "public"."email_settings" FOR DELETE TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "Members can insert email settings" ON "public"."email_settings" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "Members can manage their workspace deployments" ON "public"."agent_deployments" USING ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "wm"
  WHERE (("wm"."workspace_id" = "agent_deployments"."workspace_id") AND ("wm"."user_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "wm"
  WHERE (("wm"."workspace_id" = "agent_deployments"."workspace_id") AND ("wm"."user_id" = "auth"."uid"())))));



CREATE POLICY "Members can update email settings" ON "public"."email_settings" FOR UPDATE TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "Members can view email settings" ON "public"."email_settings" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "Super admins manage platform settings" ON "public"."platform_settings" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."platform_admins" "pa"
  WHERE (("pa"."user_id" = "auth"."uid"()) AND ("pa"."role" = 'super_admin'::"public"."platform_role"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."platform_admins" "pa"
  WHERE (("pa"."user_id" = "auth"."uid"()) AND ("pa"."role" = 'super_admin'::"public"."platform_role")))));



CREATE POLICY "Workspace admins can manage Web Chat chat agents" ON "public"."webchat_chat_agents" USING ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "member"
  WHERE (("member"."workspace_id" = "webchat_chat_agents"."workspace_id") AND ("member"."user_id" = "auth"."uid"()) AND ("member"."role" = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "member"
  WHERE (("member"."workspace_id" = "webchat_chat_agents"."workspace_id") AND ("member"."user_id" = "auth"."uid"()) AND ("member"."role" = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))))));



CREATE POLICY "Workspace members can view Web Chat chat agents" ON "public"."webchat_chat_agents" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "member"
  WHERE (("member"."workspace_id" = "webchat_chat_agents"."workspace_id") AND ("member"."user_id" = "auth"."uid"())))));



ALTER TABLE "public"."activities" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "activities_ws" ON "public"."activities" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "admins manage campaigns" ON "public"."campaigns" TO "authenticated" USING (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



CREATE POLICY "admins manage senders" ON "public"."workspace_email_senders" TO "authenticated" USING (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



CREATE POLICY "admins manage suppressions" ON "public"."email_suppressions" TO "authenticated" USING (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



CREATE POLICY "admins manage templates" ON "public"."campaign_templates" TO "authenticated" USING (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



ALTER TABLE "public"."agent_deployments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."agent_knowledge_sources" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "agents_ws" ON "public"."ai_agents" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."ai_agents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."api_keys" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "apikeys_admin" ON "public"."api_keys" TO "authenticated" USING (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



ALTER TABLE "public"."assignment_rules" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "assignment_rules_ws" ON "public"."assignment_rules" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."audit_logs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "audit_ws" ON "public"."audit_logs" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "authenticated read live announcements" ON "public"."platform_announcements" FOR SELECT TO "authenticated" USING ((("published" = true) AND (("ends_at" IS NULL) OR ("ends_at" > "now"()))));



ALTER TABLE "public"."automation_queue" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "automation_queue_ws" ON "public"."automation_queue" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."automation_runs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "automation_runs_ws" ON "public"."automation_runs" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."automation_versions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "automation_versions_ws" ON "public"."automation_versions" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."automation_webhooks" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "automation_webhooks_ws" ON "public"."automation_webhooks" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."automations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "automations_ws" ON "public"."automations" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."campaign_recipients" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."campaign_templates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."campaigns" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "campaigns_ws" ON "public"."campaigns" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."companies" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "companies_ws" ON "public"."companies" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."contact_segments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."contacts" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "contacts_ws" ON "public"."contacts" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."conversations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "conversations_ws" ON "public"."conversations" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."coupons" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."email_journeys" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."email_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."email_suppressions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."integrations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."invitations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "invitations_workspace_admin" ON "public"."invitations" TO "authenticated" USING (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



ALTER TABLE "public"."invoices" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."journey_enrollments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."journey_steps" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."knowledge_chunks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."knowledge_sources" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "knowledge_ws" ON "public"."knowledge_sources" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "members can view senders" ON "public"."workspace_email_senders" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "members manage agent-source links" ON "public"."agent_knowledge_sources" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."ai_agents" "a"
     JOIN "public"."workspace_members" "m" ON (("m"."workspace_id" = "a"."workspace_id")))
  WHERE (("a"."id" = "agent_knowledge_sources"."agent_id") AND ("m"."user_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."ai_agents" "a"
     JOIN "public"."workspace_members" "m" ON (("m"."workspace_id" = "a"."workspace_id")))
  WHERE (("a"."id" = "agent_knowledge_sources"."agent_id") AND ("m"."user_id" = "auth"."uid"())))));



CREATE POLICY "members read chunks" ON "public"."knowledge_chunks" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "m"
  WHERE (("m"."workspace_id" = "knowledge_chunks"."workspace_id") AND ("m"."user_id" = "auth"."uid"())))));



CREATE POLICY "members read own workspace flags" ON "public"."workspace_feature_flags" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "members view suppressions" ON "public"."email_suppressions" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "members write chunks" ON "public"."knowledge_chunks" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "m"
  WHERE (("m"."workspace_id" = "knowledge_chunks"."workspace_id") AND ("m"."user_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."workspace_members" "m"
  WHERE (("m"."workspace_id" = "knowledge_chunks"."workspace_id") AND ("m"."user_id" = "auth"."uid"())))));



CREATE POLICY "members_admin_manage" ON "public"."workspace_members" TO "authenticated" USING (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"]))) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



CREATE POLICY "members_insert_if_owner" ON "public"."workspace_members" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."workspaces"
  WHERE (("workspaces"."id" = "workspace_members"."workspace_id") AND ("workspaces"."owner_id" = "auth"."uid"())))));



CREATE POLICY "members_select_own_workspaces" ON "public"."workspace_members" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."messages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "messages_ws" ON "public"."messages" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."notifications" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "notifications_own" ON "public"."notifications" TO "authenticated" USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."orders" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "orders_ws" ON "public"."orders" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."payment_sessions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."plans" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "plans_public_read" ON "public"."plans" FOR SELECT USING (("is_public" = true));



ALTER TABLE "public"."platform_admins" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."platform_announcements" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."platform_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."products" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "products_ws" ON "public"."products" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profiles_self_insert" ON "public"."profiles" FOR INSERT TO "authenticated" WITH CHECK (("id" = "auth"."uid"()));



CREATE POLICY "profiles_self_select" ON "public"."profiles" FOR SELECT TO "authenticated" USING ((("id" = "auth"."uid"()) OR "public"."shares_workspace_with"("auth"."uid"(), "id")));



CREATE POLICY "profiles_self_update" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (("id" = "auth"."uid"())) WITH CHECK (("id" = "auth"."uid"()));



ALTER TABLE "public"."saved_replies" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "saved_replies_ws" ON "public"."saved_replies" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "self_view_platform_admin" ON "public"."platform_admins" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "subs_ws" ON "public"."subscriptions" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK (("public"."workspace_role"("workspace_id", "auth"."uid"()) = ANY (ARRAY['owner'::"public"."app_role", 'admin'::"public"."app_role"])));



ALTER TABLE "public"."subscriptions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "super admins manage announcements" ON "public"."platform_announcements" TO "authenticated" USING ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role")) WITH CHECK ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role"));



CREATE POLICY "super admins manage coupons" ON "public"."coupons" TO "authenticated" USING ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role")) WITH CHECK ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role"));



CREATE POLICY "super admins manage flags" ON "public"."workspace_feature_flags" TO "authenticated" USING ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role")) WITH CHECK ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role"));



CREATE POLICY "super_admin_manage_platform_admins" ON "public"."platform_admins" TO "authenticated" USING ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role")) WITH CHECK ("public"."is_platform_admin"("auth"."uid"(), 'super_admin'::"public"."platform_role"));



ALTER TABLE "public"."tasks" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "tasks_ws" ON "public"."tasks" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."usage_counters" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "usage_counters_member_read" ON "public"."usage_counters" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."usage_events" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "usage_events_member_read" ON "public"."usage_events" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."webchat_chat_agents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."webhook_deliveries" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "webhook_deliveries_ws" ON "public"."webhook_deliveries" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "wm manage journey steps" ON "public"."journey_steps" USING ((EXISTS ( SELECT 1
   FROM "public"."email_journeys" "j"
  WHERE (("j"."id" = "journey_steps"."journey_id") AND "public"."is_workspace_member"("j"."workspace_id", "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."email_journeys" "j"
  WHERE (("j"."id" = "journey_steps"."journey_id") AND "public"."is_workspace_member"("j"."workspace_id", "auth"."uid"())))));



CREATE POLICY "wm manage journeys" ON "public"."email_journeys" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "wm manage segments" ON "public"."contact_segments" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "wm update enrollments" ON "public"."journey_enrollments" FOR UPDATE USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "wm view enrollments" ON "public"."journey_enrollments" FOR SELECT USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "workspace admins write integrations" ON "public"."integrations" TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"())) WITH CHECK ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "workspace members can view their invoices" ON "public"."invoices" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "workspace members can view their payment sessions" ON "public"."payment_sessions" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "workspace members read integrations" ON "public"."integrations" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "workspace members view campaigns" ON "public"."campaigns" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "workspace members view recipients" ON "public"."campaign_recipients" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



CREATE POLICY "workspace members view templates" ON "public"."campaign_templates" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("workspace_id", "auth"."uid"()));



ALTER TABLE "public"."workspace_email_senders" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."workspace_feature_flags" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."workspace_members" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."workspaces" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "workspaces_create_own" ON "public"."workspaces" FOR INSERT TO "authenticated" WITH CHECK (("owner_id" = "auth"."uid"()));



CREATE POLICY "workspaces_member_select" ON "public"."workspaces" FOR SELECT TO "authenticated" USING ("public"."is_workspace_member"("id", "auth"."uid"()));



CREATE POLICY "workspaces_owner_delete" ON "public"."workspaces" FOR DELETE TO "authenticated" USING (("owner_id" = "auth"."uid"()));



CREATE POLICY "workspaces_owner_update" ON "public"."workspaces" FOR UPDATE TO "authenticated" USING (("owner_id" = "auth"."uid"())) WITH CHECK (("owner_id" = "auth"."uid"()));



REVOKE USAGE ON SCHEMA "public" FROM PUBLIC;
GRANT ALL ON SCHEMA "public" TO "anon";
GRANT ALL ON SCHEMA "public" TO "authenticated";
GRANT ALL ON SCHEMA "public" TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_ai_cost_leaderboard"("_limit" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_ai_cost_leaderboard"("_limit" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_ai_cost_leaderboard"("_limit" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_delete_announcement"("_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_delete_announcement"("_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_delete_announcement"("_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_delete_coupon"("_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_delete_coupon"("_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_delete_coupon"("_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_delete_workspace"("_workspace_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_delete_workspace"("_workspace_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_delete_workspace"("_workspace_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_delete_workspace_flag"("_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_delete_workspace_flag"("_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_delete_workspace_flag"("_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_get_platform_setting"("_key" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_get_platform_setting"("_key" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_get_platform_setting"("_key" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_growth_daily"("_days" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_growth_daily"("_days" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_growth_daily"("_days" integer) TO "service_role";



GRANT SELECT ON TABLE "public"."platform_announcements" TO "anon";
GRANT SELECT ON TABLE "public"."platform_announcements" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_announcements" TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_announcements"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_announcements"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_announcements"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_audit_logs"("_limit" integer, "_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_audit_logs"("_limit" integer, "_offset" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_audit_logs"("_limit" integer, "_offset" integer) TO "service_role";



GRANT SELECT ON TABLE "public"."coupons" TO "authenticated";
GRANT ALL ON TABLE "public"."coupons" TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_coupons"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_coupons"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_coupons"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_invoices"("_limit" integer, "_offset" integer, "_status" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_invoices"("_limit" integer, "_offset" integer, "_status" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_invoices"("_limit" integer, "_offset" integer, "_status" "text") TO "service_role";



GRANT SELECT ON TABLE "public"."plans" TO "anon";
GRANT SELECT ON TABLE "public"."plans" TO "authenticated";
GRANT ALL ON TABLE "public"."plans" TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_plans"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_plans"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_plans"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_subscriptions"("_limit" integer, "_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_subscriptions"("_limit" integer, "_offset" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_subscriptions"("_limit" integer, "_offset" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_users"("_limit" integer, "_offset" integer, "_search" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_users"("_limit" integer, "_offset" integer, "_search" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_users"("_limit" integer, "_offset" integer, "_search" "text") TO "service_role";



GRANT SELECT ON TABLE "public"."workspace_feature_flags" TO "authenticated";
GRANT ALL ON TABLE "public"."workspace_feature_flags" TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_workspace_flags"("_workspace_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_workspace_flags"("_workspace_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_workspace_flags"("_workspace_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_workspaces"("_limit" integer, "_offset" integer, "_search" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_workspaces"("_limit" integer, "_offset" integer, "_search" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_list_workspaces"("_limit" integer, "_offset" integer, "_search" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_platform_admins"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_platform_admins"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_platform_admins"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_platform_stats"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_platform_stats"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_platform_stats"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_refund_invoice"("_invoice_id" "uuid", "_reason" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_refund_invoice"("_invoice_id" "uuid", "_reason" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_refund_invoice"("_invoice_id" "uuid", "_reason" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_revenue_trend"("_months" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_revenue_trend"("_months" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_revenue_trend"("_months" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_set_platform_setting"("_key" "text", "_value" "jsonb", "_is_secret" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_set_platform_setting"("_key" "text", "_value" "jsonb", "_is_secret" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_set_platform_setting"("_key" "text", "_value" "jsonb", "_is_secret" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_set_workspace_flag"("_workspace_id" "uuid", "_flag_key" "text", "_enabled" boolean, "_notes" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_set_workspace_flag"("_workspace_id" "uuid", "_flag_key" "text", "_enabled" boolean, "_notes" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_set_workspace_flag"("_workspace_id" "uuid", "_flag_key" "text", "_enabled" boolean, "_notes" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_set_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text", "_status" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_set_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text", "_status" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_set_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text", "_status" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_system_health"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_system_health"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_system_health"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_update_plan"("_id" "uuid", "_name" "text", "_description" "text", "_is_public" boolean, "_price_monthly_cents" integer, "_price_yearly_cents" integer, "_trial_days" integer, "_limit_team_members" integer, "_limit_ai_tokens" integer, "_limit_monthly_messages" integer, "_limit_contacts" integer, "_limit_storage_mb" integer, "_limit_kb_mb" integer, "_limit_automations" integer, "_limit_campaigns" integer, "_limit_channels" integer, "_sort_order" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_update_plan"("_id" "uuid", "_name" "text", "_description" "text", "_is_public" boolean, "_price_monthly_cents" integer, "_price_yearly_cents" integer, "_trial_days" integer, "_limit_team_members" integer, "_limit_ai_tokens" integer, "_limit_monthly_messages" integer, "_limit_contacts" integer, "_limit_storage_mb" integer, "_limit_kb_mb" integer, "_limit_automations" integer, "_limit_campaigns" integer, "_limit_channels" integer, "_sort_order" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_update_plan"("_id" "uuid", "_name" "text", "_description" "text", "_is_public" boolean, "_price_monthly_cents" integer, "_price_yearly_cents" integer, "_trial_days" integer, "_limit_team_members" integer, "_limit_ai_tokens" integer, "_limit_monthly_messages" integer, "_limit_contacts" integer, "_limit_storage_mb" integer, "_limit_kb_mb" integer, "_limit_automations" integer, "_limit_campaigns" integer, "_limit_channels" integer, "_sort_order" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_upsert_announcement"("_id" "uuid", "_title" "text", "_body" "text", "_level" "text", "_published" boolean, "_dismissible" boolean, "_ends_at" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_upsert_announcement"("_id" "uuid", "_title" "text", "_body" "text", "_level" "text", "_published" boolean, "_dismissible" boolean, "_ends_at" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_upsert_announcement"("_id" "uuid", "_title" "text", "_body" "text", "_level" "text", "_published" boolean, "_dismissible" boolean, "_ends_at" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_upsert_coupon"("_id" "uuid", "_code" "text", "_description" "text", "_discount_percent" integer, "_discount_cents" integer, "_duration" "text", "_duration_months" integer, "_max_redemptions" integer, "_valid_until" timestamp with time zone, "_active" boolean, "_applies_to_plans" "text"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_upsert_coupon"("_id" "uuid", "_code" "text", "_description" "text", "_discount_percent" integer, "_discount_cents" integer, "_duration" "text", "_duration_months" integer, "_max_redemptions" integer, "_valid_until" timestamp with time zone, "_active" boolean, "_applies_to_plans" "text"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_upsert_coupon"("_id" "uuid", "_code" "text", "_description" "text", "_discount_percent" integer, "_discount_cents" integer, "_duration" "text", "_duration_months" integer, "_max_redemptions" integer, "_valid_until" timestamp with time zone, "_active" boolean, "_applies_to_plans" "text"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_workspace_detail"("_workspace_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_workspace_detail"("_workspace_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_workspace_detail"("_workspace_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."change_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."change_workspace_plan"("_workspace_id" "uuid", "_plan_code" "text", "_interval" "text") TO "service_role";



GRANT SELECT ON TABLE "public"."platform_admins" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_admins" TO "service_role";



REVOKE ALL ON FUNCTION "public"."claim_super_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."claim_super_admin"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."configure_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid", "_chat_agents" "jsonb", "_business_hours" "jsonb", "_handoff_keywords" "text"[], "_handoff_message" "text", "_out_of_hours_message" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."configure_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid", "_chat_agents" "jsonb", "_business_hours" "jsonb", "_handoff_keywords" "text"[], "_handoff_message" "text", "_out_of_hours_message" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."disable_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."disable_webchat_chat_agents"("_workspace_id" "uuid", "_integration_id" "uuid", "_agent_id" "uuid") TO "authenticated";



GRANT ALL ON FUNCTION "public"."enroll_in_journey"("_workspace_id" "uuid", "_journey_id" "uuid", "_email" "text", "_contact_id" "uuid", "_metadata" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."enroll_in_journey"("_workspace_id" "uuid", "_journey_id" "uuid", "_email" "text", "_contact_id" "uuid", "_metadata" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."grant_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."grant_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."increment_usage"("_workspace_id" "uuid", "_metric" "text", "_delta" bigint, "_metadata" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."increment_usage"("_workspace_id" "uuid", "_metric" "text", "_delta" bigint, "_metadata" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."increment_usage"("_workspace_id" "uuid", "_metric" "text", "_delta" bigint, "_metadata" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."insert_webchat_ai_reply_if_enabled"("_workspace_id" "uuid", "_conversation_id" "uuid", "_body" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."insert_webchat_ai_reply_if_enabled"("_workspace_id" "uuid", "_conversation_id" "uuid", "_body" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."is_workspace_member"("_workspace_id" "uuid", "_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_workspace_member"("_workspace_id" "uuid", "_user_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."match_contacts_for_segment"("_workspace_id" "uuid", "_segment" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."match_contacts_for_segment"("_workspace_id" "uuid", "_segment" "jsonb") TO "authenticated";



GRANT ALL ON FUNCTION "public"."recount_segment"("_segment_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."recount_segment"("_segment_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."revoke_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."revoke_platform_admin"("_user_id" "uuid", "_role" "public"."platform_role") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_updated_at"() FROM PUBLIC;



GRANT ALL ON FUNCTION "public"."sync_segment_journeys"("_limit_journeys" integer) TO "service_role";
GRANT ALL ON FUNCTION "public"."sync_segment_journeys"("_limit_journeys" integer) TO "authenticated";



GRANT ALL ON FUNCTION "public"."workspace_plan_snapshot"("_workspace_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."workspace_plan_snapshot"("_workspace_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."workspace_role"("_workspace_id" "uuid", "_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."workspace_role"("_workspace_id" "uuid", "_user_id" "uuid") TO "authenticated";



GRANT SELECT,INSERT ON TABLE "public"."activities" TO "authenticated";
GRANT ALL ON TABLE "public"."activities" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."agent_deployments" TO "authenticated";
GRANT ALL ON TABLE "public"."agent_deployments" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."agent_knowledge_sources" TO "authenticated";
GRANT ALL ON TABLE "public"."agent_knowledge_sources" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."ai_agents" TO "authenticated";
GRANT ALL ON TABLE "public"."ai_agents" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."api_keys" TO "authenticated";
GRANT ALL ON TABLE "public"."api_keys" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."assignment_rules" TO "authenticated";
GRANT ALL ON TABLE "public"."assignment_rules" TO "service_role";



GRANT SELECT,INSERT ON TABLE "public"."audit_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."audit_logs" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."automation_queue" TO "authenticated";
GRANT ALL ON TABLE "public"."automation_queue" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."automation_runs" TO "authenticated";
GRANT ALL ON TABLE "public"."automation_runs" TO "service_role";



GRANT SELECT,INSERT,DELETE ON TABLE "public"."automation_versions" TO "authenticated";
GRANT ALL ON TABLE "public"."automation_versions" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."automation_webhooks" TO "authenticated";
GRANT ALL ON TABLE "public"."automation_webhooks" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."automations" TO "authenticated";
GRANT ALL ON TABLE "public"."automations" TO "service_role";



GRANT SELECT ON TABLE "public"."campaign_recipients" TO "authenticated";
GRANT ALL ON TABLE "public"."campaign_recipients" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."campaign_templates" TO "authenticated";
GRANT ALL ON TABLE "public"."campaign_templates" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."campaigns" TO "authenticated";
GRANT ALL ON TABLE "public"."campaigns" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."companies" TO "authenticated";
GRANT ALL ON TABLE "public"."companies" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."contact_segments" TO "authenticated";
GRANT ALL ON TABLE "public"."contact_segments" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."contacts" TO "authenticated";
GRANT ALL ON TABLE "public"."contacts" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."conversations" TO "authenticated";
GRANT ALL ON TABLE "public"."conversations" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."email_journeys" TO "authenticated";
GRANT ALL ON TABLE "public"."email_journeys" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."email_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."email_settings" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."email_suppressions" TO "authenticated";
GRANT ALL ON TABLE "public"."email_suppressions" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."integrations" TO "authenticated";
GRANT ALL ON TABLE "public"."integrations" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."invitations" TO "authenticated";
GRANT ALL ON TABLE "public"."invitations" TO "service_role";



GRANT SELECT,USAGE ON SEQUENCE "public"."invoice_number_seq" TO "service_role";



GRANT SELECT ON TABLE "public"."invoices" TO "authenticated";
GRANT ALL ON TABLE "public"."invoices" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."journey_enrollments" TO "authenticated";
GRANT ALL ON TABLE "public"."journey_enrollments" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."journey_steps" TO "authenticated";
GRANT ALL ON TABLE "public"."journey_steps" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."knowledge_chunks" TO "authenticated";
GRANT ALL ON TABLE "public"."knowledge_chunks" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."knowledge_sources" TO "authenticated";
GRANT ALL ON TABLE "public"."knowledge_sources" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."messages" TO "authenticated";
GRANT ALL ON TABLE "public"."messages" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."notifications" TO "authenticated";
GRANT ALL ON TABLE "public"."notifications" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."orders" TO "authenticated";
GRANT ALL ON TABLE "public"."orders" TO "service_role";



GRANT SELECT ON TABLE "public"."payment_sessions" TO "authenticated";
GRANT ALL ON TABLE "public"."payment_sessions" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."platform_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_settings" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."products" TO "authenticated";
GRANT ALL ON TABLE "public"."products" TO "service_role";



GRANT SELECT,INSERT,UPDATE ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."saved_replies" TO "authenticated";
GRANT ALL ON TABLE "public"."saved_replies" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."subscriptions" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."tasks" TO "authenticated";
GRANT ALL ON TABLE "public"."tasks" TO "service_role";



GRANT SELECT ON TABLE "public"."usage_counters" TO "authenticated";
GRANT ALL ON TABLE "public"."usage_counters" TO "service_role";



GRANT SELECT ON TABLE "public"."usage_events" TO "authenticated";
GRANT ALL ON TABLE "public"."usage_events" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."webchat_chat_agents" TO "authenticated";
GRANT ALL ON TABLE "public"."webchat_chat_agents" TO "service_role";



GRANT SELECT,INSERT ON TABLE "public"."webhook_deliveries" TO "authenticated";
GRANT ALL ON TABLE "public"."webhook_deliveries" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."workspace_email_senders" TO "authenticated";
GRANT ALL ON TABLE "public"."workspace_email_senders" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."workspace_members" TO "authenticated";
GRANT ALL ON TABLE "public"."workspace_members" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."workspaces" TO "authenticated";
GRANT ALL ON TABLE "public"."workspaces" TO "service_role";




