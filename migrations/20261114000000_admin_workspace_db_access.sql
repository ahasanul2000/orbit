-- Migration: Super Admin inside a customer's workspace — database functions
-- File: migrations/20261114000000_admin_workspace_db_access.sql
-- [ADMIN-WORKSPACE · Ahasanul]  Undo: 20261114000000_admin_workspace_db_access.rollback.sql
--
-- Six functions check "is this user a member of the workspace?" themselves, so
-- they refused the Super Admin working inside a customer's account ("Enter
-- workspace"). This lets a platform admin through the same way the server code
-- does; nothing else in them changes.
--
--   match_contacts_for_segment     Segments preview
--   recount_segment                Segment contact count
--   workspace_plan_snapshot        Billing page plan details (read only)
--   configure_webchat_chat_agents  Web Chat agent deploy
--   disable_webchat_chat_agents    Web Chat agent off
--   increment_usage                Playground usage counter (billed to the workspace)
--
-- Not changed on purpose: change_workspace_plan (plan change stays owner/admin only).
--
-- The function bodies are NOT copied here: each one is read from the database,
-- only its membership check is edited, and it is re-created. So whatever
-- version a database has (live and local differ) keeps everything else as is.
-- If a check isn't found exactly once, the whole migration stops and nothing
-- changes. Running it twice is harmless.
--
-- Members are unaffected: a member already passes these checks; webchat's
-- owner/admin check still applies to members — only a platform admin who
-- isn't a member of the workspace is let through.

DO $migration$
DECLARE
  _p record;
  _def text;
  _hits int;
BEGIN
  FOR _p IN
    SELECT * FROM (VALUES
      ('public.match_contacts_for_segment(uuid, jsonb)'::regprocedure,
       'public.is_workspace_member(_workspace_id, auth.uid())',
       '(public.is_workspace_member(_workspace_id, auth.uid()) OR public.is_platform_admin(auth.uid()))'),
      ('public.recount_segment(uuid)'::regprocedure,
       'public.is_workspace_member(_ws, auth.uid())',
       '(public.is_workspace_member(_ws, auth.uid()) OR public.is_platform_admin(auth.uid()))'),
      ('public.workspace_plan_snapshot(uuid)'::regprocedure,
       'public.is_workspace_member(_workspace_id, auth.uid())',
       '(public.is_workspace_member(_workspace_id, auth.uid()) OR public.is_platform_admin(auth.uid()))'),
      ('public.increment_usage(uuid, text, bigint, jsonb)'::regprocedure,
       'public.is_workspace_member(_workspace_id, auth.uid())',
       '(public.is_workspace_member(_workspace_id, auth.uid()) OR public.is_platform_admin(auth.uid()))'),
      ('public.configure_webchat_chat_agents(uuid, uuid, uuid, jsonb, jsonb, text[], text, text)'::regprocedure,
       'raise exception ''Only workspace owners and admins can configure channel deployments'';',
       'if not (public.is_platform_admin(auth.uid()) and not public.is_workspace_member(_workspace_id, auth.uid())) then raise exception ''Only workspace owners and admins can configure channel deployments''; end if;'),
      ('public.disable_webchat_chat_agents(uuid, uuid, uuid)'::regprocedure,
       'raise exception ''Only workspace owners and admins can configure channel deployments'';',
       'if not (public.is_platform_admin(auth.uid()) and not public.is_workspace_member(_workspace_id, auth.uid())) then raise exception ''Only workspace owners and admins can configure channel deployments''; end if;')
    ) AS t(fn, old_check, new_check)
  LOOP
    _def := pg_get_functiondef(_p.fn);
    -- Already done (none of these mentioned platform admins before).
    CONTINUE WHEN strpos(_def, 'is_platform_admin') > 0;
    _hits := (length(_def) - length(replace(_def, _p.old_check, ''))) / length(_p.old_check);
    IF _hits <> 1 THEN
      RAISE EXCEPTION 'admin-workspace migration: % has the check % times (expected 1); nothing changed', _p.fn, _hits;
    END IF;
    EXECUTE replace(_def, _p.old_check, _p.new_check);
  END LOOP;
END
$migration$;
