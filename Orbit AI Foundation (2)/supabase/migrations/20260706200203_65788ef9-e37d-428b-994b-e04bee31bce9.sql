
-- Ensure enum values exist (idempotent)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_enum e ON t.oid = e.enumtypid WHERE t.typname='channel_type' AND e.enumlabel='whatsapp') THEN
    -- try to add; if enum name differs, skip
    BEGIN
      ALTER TYPE public.channel_type ADD VALUE IF NOT EXISTS 'whatsapp';
      ALTER TYPE public.channel_type ADD VALUE IF NOT EXISTS 'messenger';
      ALTER TYPE public.channel_type ADD VALUE IF NOT EXISTS 'instagram';
    EXCEPTION WHEN undefined_object THEN NULL;
    END;
  END IF;
END $$;

-- integrations table
CREATE TABLE IF NOT EXISTS public.integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('whatsapp','messenger','instagram')),
  status text NOT NULL DEFAULT 'disconnected' CHECK (status IN ('disconnected','connected','error')),
  credentials jsonb NOT NULL DEFAULT '{}'::jsonb,
  webhook_verify_token text NOT NULL DEFAULT encode(gen_random_bytes(24), 'hex'),
  external_account_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_error text,
  connected_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, provider)
);
CREATE INDEX IF NOT EXISTS integrations_lookup_idx ON public.integrations (provider, external_account_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.integrations TO authenticated;
GRANT ALL ON public.integrations TO service_role;

ALTER TABLE public.integrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "workspace members read integrations" ON public.integrations;
CREATE POLICY "workspace members read integrations" ON public.integrations
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

DROP POLICY IF EXISTS "workspace admins write integrations" ON public.integrations;
CREATE POLICY "workspace admins write integrations" ON public.integrations
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()))
  WITH CHECK (public.is_workspace_member(workspace_id, auth.uid()));

DROP TRIGGER IF EXISTS set_integrations_updated_at ON public.integrations;
CREATE TRIGGER set_integrations_updated_at BEFORE UPDATE ON public.integrations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Extend conversations / messages
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS integration_id uuid REFERENCES public.integrations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS external_thread_id text;
CREATE INDEX IF NOT EXISTS conversations_external_thread_idx
  ON public.conversations (workspace_id, channel, external_thread_id);

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS external_message_id text,
  ADD COLUMN IF NOT EXISTS delivery_status text NOT NULL DEFAULT 'sent';
CREATE INDEX IF NOT EXISTS messages_external_id_idx
  ON public.messages (external_message_id) WHERE external_message_id IS NOT NULL;

-- Realtime
ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER TABLE public.conversations REPLICA IDENTITY FULL;
DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.messages; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations; EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;
