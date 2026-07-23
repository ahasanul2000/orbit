
DROP TABLE IF EXISTS public.deals CASCADE;
DROP TABLE IF EXISTS public.pipeline_stages CASCADE;
DROP TABLE IF EXISTS public.pipelines CASCADE;

-- Rebuild admin_workspace_detail without deals count
CREATE OR REPLACE FUNCTION public.admin_workspace_detail(_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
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
