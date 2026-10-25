-- Prevent connecting the same messaging channel / page / phone to multiple workspaces simultaneously.
-- Allows 'facebook_account' (admin personal login profile) to be shared across workspaces.
CREATE UNIQUE INDEX IF NOT EXISTS idx_integrations_unique_connected_channel
  ON public.integrations (provider, external_account_id)
  WHERE status = 'connected'
    AND provider != 'facebook_account'
    AND external_account_id IS NOT NULL;
