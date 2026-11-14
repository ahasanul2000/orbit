-- Rollback: Super Admin inside a customer's workspace — database functions
-- File: migrations/20261114000000_admin_workspace_db_access.rollback.sql
-- [ADMIN-WORKSPACE · Ahasanul]
--
-- Puts back the six membership checks exactly as they were before
-- 20261114000000_admin_workspace_db_access.sql. Same approach: each function
-- is read from the database, only the check is edited back. Running it twice,
-- or on a database that never had the migration, is harmless.

DO $rollback$
DECLARE
  _p record;
  _def text;
  _hits int;
BEGIN
  FOR _p IN
    SELECT * FROM (VALUES
      ('public.match_contacts_for_segment(uuid, jsonb)'::regprocedure,
       '(public.is_workspace_member(_workspace_id, auth.uid()) OR public.is_platform_admin(auth.uid()))',
       'public.is_workspace_member(_workspace_id, auth.uid())'),
      ('public.recount_segment(uuid)'::regprocedure,
       '(public.is_workspace_member(_ws, auth.uid()) OR public.is_platform_admin(auth.uid()))',
       'public.is_workspace_member(_ws, auth.uid())'),
      ('public.workspace_plan_snapshot(uuid)'::regprocedure,
       '(public.is_workspace_member(_workspace_id, auth.uid()) OR public.is_platform_admin(auth.uid()))',
       'public.is_workspace_member(_workspace_id, auth.uid())'),
      ('public.increment_usage(uuid, text, bigint, jsonb)'::regprocedure,
       '(public.is_workspace_member(_workspace_id, auth.uid()) OR public.is_platform_admin(auth.uid()))',
       'public.is_workspace_member(_workspace_id, auth.uid())'),
      ('public.configure_webchat_chat_agents(uuid, uuid, uuid, jsonb, jsonb, text[], text, text)'::regprocedure,
       'if not (public.is_platform_admin(auth.uid()) and not public.is_workspace_member(_workspace_id, auth.uid())) then raise exception ''Only workspace owners and admins can configure channel deployments''; end if;',
       'raise exception ''Only workspace owners and admins can configure channel deployments'';'),
      ('public.disable_webchat_chat_agents(uuid, uuid, uuid)'::regprocedure,
       'if not (public.is_platform_admin(auth.uid()) and not public.is_workspace_member(_workspace_id, auth.uid())) then raise exception ''Only workspace owners and admins can configure channel deployments''; end if;',
       'raise exception ''Only workspace owners and admins can configure channel deployments'';')
    ) AS t(fn, old_check, new_check)
  LOOP
    _def := pg_get_functiondef(_p.fn);
    -- Not applied here (or already rolled back).
    CONTINUE WHEN strpos(_def, 'is_platform_admin') = 0;
    _hits := (length(_def) - length(replace(_def, _p.old_check, ''))) / length(_p.old_check);
    IF _hits <> 1 THEN
      RAISE EXCEPTION 'admin-workspace rollback: % has the check % times (expected 1); nothing changed', _p.fn, _hits;
    END IF;
    EXECUTE replace(_def, _p.old_check, _p.new_check);
  END LOOP;
END
$rollback$;
