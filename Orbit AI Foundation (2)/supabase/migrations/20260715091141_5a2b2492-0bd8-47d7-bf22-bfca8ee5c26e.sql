
CREATE OR REPLACE FUNCTION public.admin_get_platform_setting(_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v jsonb;
BEGIN
  IF auth.role() <> 'service_role'
     AND NOT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  SELECT value INTO v FROM public.platform_settings WHERE key = _key;
  RETURN COALESCE(v, '{}'::jsonb);
END; $$;

CREATE OR REPLACE FUNCTION public.admin_set_platform_setting(_key text, _value jsonb, _is_secret boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF auth.role() <> 'service_role'
     AND NOT EXISTS (SELECT 1 FROM public.platform_admins WHERE user_id = auth.uid() AND role = 'super_admin') THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  INSERT INTO public.platform_settings(key, value, is_secret, updated_at, updated_by)
  VALUES (_key, _value, _is_secret, now(), auth.uid())
  ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value, is_secret = EXCLUDED.is_secret,
        updated_at = now(), updated_by = COALESCE(auth.uid(), public.platform_settings.updated_by);
END; $$;

REVOKE EXECUTE ON FUNCTION public.admin_get_platform_setting(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_set_platform_setting(text, jsonb, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_platform_setting(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_platform_setting(text, jsonb, boolean) TO service_role;
