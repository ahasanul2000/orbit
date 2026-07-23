INSERT INTO public.platform_settings (key, value, is_secret, updated_at)
VALUES (
  'meta_webhook_verify_token',
  jsonb_build_object('value', encode(gen_random_bytes(24), 'hex')),
  false,
  now()
)
ON CONFLICT (key) DO NOTHING;