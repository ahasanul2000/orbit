CREATE OR REPLACE FUNCTION public.prevent_inactive_integration_conversation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _integration public.integrations%ROWTYPE;
BEGIN
  IF NEW.integration_id IS NULL OR NEW.channel NOT IN ('messenger', 'instagram', 'whatsapp') THEN
    RETURN NEW;
  END IF;

  SELECT * INTO _integration
  FROM public.integrations
  WHERE id = NEW.integration_id;

  IF _integration.id IS NULL THEN
    RAISE EXCEPTION 'Integration not found for conversation';
  END IF;

  IF _integration.status <> 'connected'
     OR _integration.workspace_id <> NEW.workspace_id
     OR _integration.provider <> NEW.channel THEN
    RAISE EXCEPTION 'Cannot save conversation for an inactive or mismatched integration';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_inactive_integration_conversation_trigger ON public.conversations;
CREATE TRIGGER prevent_inactive_integration_conversation_trigger
BEFORE INSERT OR UPDATE OF integration_id, workspace_id, channel
ON public.conversations
FOR EACH ROW
EXECUTE FUNCTION public.prevent_inactive_integration_conversation();

REVOKE ALL ON FUNCTION public.prevent_inactive_integration_conversation() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prevent_inactive_integration_conversation() FROM anon;
REVOKE ALL ON FUNCTION public.prevent_inactive_integration_conversation() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.prevent_inactive_integration_conversation() TO service_role;